import type { LoadedDocument, PageText, TextSource } from "../types.js";
import { ocrImage } from "./ocr.js";
import { hasTextLayer, readPdfText, renderPdfPage } from "./pdf.js";

export const MAX_BYTES = 10 * 1024 * 1024;

export class UnsupportedFileError extends Error {}

export function sniffMime(bytes: Uint8Array, filename = ""): string {
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "application/pdf";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  const ext = filename.toLowerCase().split(".").pop();
  return ext === "pdf"
    ? "application/pdf"
    : ext === "png"
      ? "image/png"
      : ext === "jpg" || ext === "jpeg"
        ? "image/jpeg"
        : "application/octet-stream";
}

/**
 * Default TextSource: PDF text layer via pdfjs-dist, with per-page OCR fallback
 * (tesseract.js, ind+eng) for pages without one, and OCR for JPG/PNG.
 */
export class DefaultTextSource implements TextSource {
  async load(bytes: Uint8Array, filename: string): Promise<LoadedDocument> {
    if (bytes.byteLength > MAX_BYTES) throw new UnsupportedFileError("File is larger than 10 MB");
    const mimeType = sniffMime(bytes, filename);
    if (mimeType === "image/jpeg" || mimeType === "image/png") {
      return { pages: [{ page: 1, text: await ocrImage(bytes) }], origin: "ocr", mimeType };
    }
    if (mimeType !== "application/pdf") throw new UnsupportedFileError("Only PDF, JPG and PNG files are supported");

    const textPages = await readPdfText(bytes);
    let usedOcr = false;
    const pages: PageText[] = [];
    for (const p of textPages) {
      if (hasTextLayer(p.text)) {
        pages.push(p);
        continue;
      }
      usedOcr = true;
      const png = await renderPdfPage(bytes, p.page);
      pages.push({ page: p.page, text: await ocrImage(png) });
    }
    return { pages, origin: usedOcr ? "ocr" : "pdf-text", mimeType };
  }
}
