import { createExtractor } from "./extractor/index.js";
import { DefaultTextSource } from "./loader/index.js";
import type { CV } from "./schema.js";
import type { Extractor, PipelineResult, TextSource, Verifier } from "./types.js";
import { EvidenceVerifier } from "./verify.js";
import { ruleWarnings } from "./warnings.js";

export interface PipelineDeps {
  textSource: TextSource;
  extractor: Extractor;
  verifier: Verifier;
}

export function defaultDeps(extractorName?: string): PipelineDeps {
  return { textSource: new DefaultTextSource(), extractor: createExtractor(extractorName), verifier: new EvidenceVerifier() };
}

/** file → loader (pdf text | OCR) → page-tagged text → Extractor → evidence verifier → rule warnings → result */
export async function runPipeline(
  bytes: Uint8Array,
  filename: string,
  deps: PipelineDeps,
  opts: { now?: Date } = {},
): Promise<PipelineResult> {
  const t0 = performance.now();
  const doc = await deps.textSource.load(bytes, filename);
  const t1 = performance.now();
  const extraction = await deps.extractor.extract(doc.pages);
  const t2 = performance.now();
  const verified = deps.verifier.verify(extraction.cv, doc.pages);
  const warnings = [...ruleWarnings(verified.cv, { now: opts.now }), ...verified.warnings];
  const cv: CV = { ...verified.cv, warnings };
  const t3 = performance.now();
  return {
    cv,
    pages: doc.pages,
    meta: {
      file: filename,
      origin: doc.origin,
      extractor: deps.extractor.name,
      model: extraction.model,
      attempts: extraction.attempts,
      latencyMs: { load: Math.round(t1 - t0), extract: Math.round(t2 - t1), total: Math.round(t3 - t0) },
      usage: extraction.usage,
    },
  };
}
