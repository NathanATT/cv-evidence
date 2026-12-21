import { findQuote } from "./fuzzy.js";
import { collectFields, type ExtractedCV, type Warning } from "./schema.js";
import type { PageText, Verifier } from "./types.js";

export const EVIDENCE_THRESHOLD = 0.9;

/**
 * Confirm every evidence quote really appears in the source (fuzzy ≥ 0.9 to
 * tolerate OCR noise). Verified quotes get exact charStart/charEnd offsets; anything
 * else is downgraded to `low` confidence with an UNVERIFIED_EVIDENCE warning.
 */
export class EvidenceVerifier implements Verifier {
  constructor(private readonly threshold = EVIDENCE_THRESHOLD) {}

  verify(input: ExtractedCV, pages: PageText[]): { cv: ExtractedCV; warnings: Warning[] } {
    const cv: ExtractedCV = structuredClone(input);
    const warnings: Warning[] = [];
    for (const { path, field } of collectFields(cv)) {
      if (field.value === null) {
        field.evidence = null;
        continue;
      }
      if (field.evidence === null || field.evidence.quote.trim() === "") {
        field.confidence = "low";
        field.evidence = null;
        warnings.push({ code: "UNVERIFIED_EVIDENCE", message: `${path} has a value but no evidence quote` });
        continue;
      }
      const ev = field.evidence;
      const ordered = [...pages].sort((a, b) => (a.page === ev.page ? -1 : b.page === ev.page ? 1 : 0));
      let found: { page: number; start: number; end: number; score: number } | null = null;
      for (const p of ordered) {
        const m = findQuote(ev.quote, p.text);
        if (m && m.score >= this.threshold && (!found || m.score > found.score)) {
          found = { page: p.page, ...m };
          if (m.score === 1) break;
        }
      }
      if (found) {
        ev.page = found.page;
        ev.charStart = found.start;
        ev.charEnd = found.end;
      } else {
        ev.charStart = undefined;
        ev.charEnd = undefined;
        field.confidence = "low";
        warnings.push({
          code: "UNVERIFIED_EVIDENCE",
          message: `${path}: quote "${truncate(ev.quote)}" was not found in the source text`,
        });
      }
    }
    return { cv, warnings };
  }
}

const truncate = (s: string) => (s.length > 60 ? `${s.slice(0, 57)}...` : s);
