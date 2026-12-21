import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createWorker, type Worker } from "tesseract.js";

const require = createRequire(import.meta.url);

/**
 * Tesseract language data ships as npm packages (@tesseract.js-data/*), so OCR works
 * offline and is reproducible. Both files are copied into one folder because
 * tesseract.js reads every language from a single langPath.
 */
function langDir(): string {
  const dir = join(tmpdir(), "cv-evidence-tessdata");
  mkdirSync(dir, { recursive: true });
  for (const lang of ["ind", "eng"]) {
    const target = join(dir, `${lang}.traineddata.gz`);
    if (existsSync(target)) continue;
    const pkg = require(`@tesseract.js-data/${lang}`) as { langPath: string };
    copyFileSync(join(pkg.langPath, `${lang}.traineddata.gz`), target);
  }
  return dir;
}

let workerPromise: Promise<Worker> | null = null;

function getWorker(): Promise<Worker> {
  workerPromise ??= createWorker(["ind", "eng"], 1, {
    langPath: langDir(),
    gzip: true,
    cacheMethod: "none",
  });
  return workerPromise;
}

/**
 * Clean up a phone photo for OCR: honour EXIF rotation, greyscale, a 3x3 median filter
 * to remove sensor noise (without it Tesseract reads the speckle as text), then stretch
 * contrast. Tesseract handles the small skew itself.
 */
export async function preprocess(image: Uint8Array): Promise<Buffer> {
  return sharp(image).rotate().greyscale().median(3).normalise().png().toBuffer();
}

export async function ocrImage(image: Uint8Array): Promise<string> {
  const worker = await getWorker();
  const prepared = await preprocess(image);
  const { data } = await worker.recognize(prepared);
  return data.text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function shutdownOcr(): Promise<void> {
  if (!workerPromise) return;
  const w = await workerPromise;
  workerPromise = null;
  await w.terminate();
}
