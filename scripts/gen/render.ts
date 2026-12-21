import { existsSync } from "node:fs";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { PDFDocument, type PDFFont, rgb, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { Layout, type Measure, PAGE_H, PAGE_W, type Run } from "./layout.js";
import type { Rng } from "./random.js";

export async function makeMeasure(): Promise<Measure> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  return (text, size, b) => (b ? bold : regular).widthOfTextAtSize(text, size);
}

export async function newLayout(): Promise<Layout> {
  return new Layout(await makeMeasure());
}

const FIXED_DATE = new Date("2026-12-01T00:00:00Z");

/** Text PDF with a real text layer (Helvetica, A4). Metadata dates are fixed so output is reproducible. */
export async function renderPdf(layout: Layout, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setProducer("cv-evidence synthetic generator");
  doc.setCreator("cv-evidence");
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let p = 1; p <= layout.pageCount; p++) {
    const page = doc.addPage([PAGE_W, PAGE_H]);
    for (const r of layout.runs.filter((x) => x.page === p)) {
      const font: PDFFont = r.bold ? bold : regular;
      page.drawText(r.text, { x: r.x, y: PAGE_H - r.y, size: r.size, font, color: rgb(0.1, 0.1, 0.12) });
    }
  }
  return doc.save({ useObjectStreams: false });
}

const DPI = 150;
const SCALE = DPI / 72;
let fontsReady = false;
function ensureFonts() {
  if (fontsReady) return;
  for (const f of ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]) {
    if (existsSync(f)) GlobalFonts.registerFromPath(f);
  }
  fontsReady = true;
}

/** Draw page 1 of a layout to a clean PNG at 150 dpi. */
export function renderImage(layout: Layout, page = 1): Buffer {
  ensureFonts();
  const w = Math.round(PAGE_W * SCALE);
  const h = Math.round(PAGE_H * SCALE);
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#1a1a1f";
  for (const r of layout.runs.filter((x: Run) => x.page === page)) {
    ctx.font = `${r.bold ? "bold " : ""}${(r.size * SCALE).toFixed(1)}px "DejaVu Sans", sans-serif`;
    ctx.fillText(r.text, r.x * SCALE, r.y * SCALE);
  }
  return canvas.toBuffer("image/png");
}

/** Imitate a phone photo: small rotation, blur, uneven brightness, sensor noise, heavy JPEG compression. */
export async function degrade(png: Buffer, rng: Rng): Promise<Buffer> {
  const angle = (rng.chance(0.5) ? -1 : 1) * (1 + rng.next() * 2.5);
  const rotated = await sharp(png)
    .rotate(angle, { background: { r: 238, g: 235, b: 228 } })
    .blur(0.7 + rng.next() * 0.5)
    .modulate({ brightness: 0.9 + rng.next() * 0.08 })
    .greyscale()
    .png()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = rotated.info;
  const noise = Buffer.alloc(width * height);
  for (let i = 0; i < noise.length; i++) noise[i] = 205 + Math.floor(rng.next() * 51);
  const composed = await sharp(rotated.data)
    .composite([{ input: noise, raw: { width, height, channels: 1 }, blend: "multiply" }])
    .png()
    .toBuffer();
  const noisy = await sharp(composed)
    .resize({ width: Math.round(width * (0.8 + rng.next() * 0.1)) })
    .jpeg({ quality: 28 + rng.int(0, 12), mozjpeg: false })
    .toBuffer();
  return noisy;
}

/** Wrap a JPEG in an image-only PDF (a "scanned" PDF with no text layer). */
export async function imagePdf(jpg: Buffer, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setProducer("cv-evidence synthetic generator");
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  const img = await doc.embedJpg(jpg);
  const page = doc.addPage([PAGE_W, PAGE_H]);
  page.drawImage(img, { x: 0, y: 0, width: PAGE_W, height: PAGE_H });
  return doc.save({ useObjectStreams: false });
}
