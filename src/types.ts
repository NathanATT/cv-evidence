import type { CV, ExtractedCV, Warning } from "./schema.js";

/** Text of one page, 1-based. */
export interface PageText {
  page: number;
  text: string;
}

export type TextOrigin = "pdf-text" | "ocr";

export interface LoadedDocument {
  pages: PageText[];
  origin: TextOrigin;
  mimeType: string;
}

/** Port: turns file bytes into page-tagged text. */
export interface TextSource {
  load(bytes: Uint8Array, filename: string): Promise<LoadedDocument>;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface ExtractionResult {
  cv: ExtractedCV;
  usage: Usage;
  attempts: number;
  model: string;
}

/** Port: turns page-tagged text into a schema-valid CV (without warnings). */
export interface Extractor {
  readonly name: string;
  extract(pages: PageText[]): Promise<ExtractionResult>;
}

/** Port: checks evidence against the source and returns the adjusted CV plus warnings. */
export interface Verifier {
  verify(cv: ExtractedCV, pages: PageText[]): { cv: ExtractedCV; warnings: Warning[] };
}

export interface PipelineResult {
  cv: CV;
  pages: PageText[];
  meta: {
    file: string;
    origin: TextOrigin;
    extractor: string;
    model: string;
    attempts: number;
    latencyMs: { load: number; extract: number; total: number };
    usage: Usage;
  };
}
