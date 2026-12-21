import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const require = createRequire(import.meta.url);
const PDFJS_DIR = dirname(require.resolve("pdfjs-dist/package.json"));
const STANDARD_FONTS = `${join(PDFJS_DIR, "standard_fonts")}/`;

function open(bytes: Uint8Array) {
  return getDocument({
    data: bytes.slice(),
    standardFontDataUrl: STANDARD_FONTS,
    verbosity: 0,
  });
}

export interface PdfPage {
  page: number;
  text: string;
}

interface TextItemLike {
  str: string;
  hasEOL: boolean;
  transform: number[];
}

/** Minimum non-whitespace characters for a page to count as having a text layer. */
export const MIN_TEXT_CHARS = 25;

/** Extract the text layer of every page, keeping reading order and line breaks. */
export async function readPdfText(bytes: Uint8Array): Promise<PdfPage[]> {
  const task = open(bytes);
  const doc = await task.promise;
  try {
    const pages: PdfPage[] = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      let text = "";
      let lastY: number | null = null;
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const item = raw as TextItemLike;
        const y = item.transform[5];
        if (lastY !== null && Math.abs(y - lastY) > 2 && !text.endsWith("\n")) text += "\n";
        else if (text && !text.endsWith("\n") && !text.endsWith(" ") && item.str && !item.str.startsWith(" ")) text += " ";
        text += item.str;
        if (item.hasEOL && !text.endsWith("\n")) text += "\n";
        lastY = y;
      }
      pages.push({ page: p, text: tidy(text) });
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/** Render one page to PNG (for OCR of scanned pages). */
export async function renderPdfPage(bytes: Uint8Array, pageNumber: number, scale = 2): Promise<Buffer> {
  const task = open(bytes);
  const doc = await task.promise;
  try {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    // pdfjs uses @napi-rs/canvas under Node for its canvas factory
    const factory = (doc as unknown as { canvasFactory: CanvasFactoryLike }).canvasFactory;
    const { canvas, context } = factory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvas, canvasContext: context, viewport } as never).promise;
    return (canvas as { toBuffer(mime: string): Buffer }).toBuffer("image/png");
  } finally {
    await task.destroy();
  }
}

interface CanvasFactoryLike {
  create(w: number, h: number): { canvas: unknown; context: unknown };
}

function tidy(s: string): string {
  return s
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function hasTextLayer(text: string): boolean {
  return text.replace(/\s/g, "").length >= MIN_TEXT_CHARS;
}
