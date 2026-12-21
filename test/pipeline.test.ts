import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HeuristicExtractor } from "../src/extractor/heuristic.js";
import { DefaultTextSource, sniffMime } from "../src/loader/index.js";
import { hasTextLayer } from "../src/loader/pdf.js";
import { runPipeline } from "../src/pipeline.js";
import { EvidenceVerifier } from "../src/verify.js";

const file = (name: string) => new Uint8Array(readFileSync(join(import.meta.dirname, "..", "dataset", "files", name)));

describe("loader", () => {
  it("reads the text layer of a two-page PDF with a cover letter", async () => {
    const doc = await new DefaultTextSource().load(file("cv-22-cover-letter.pdf"), "cv-22-cover-letter.pdf");
    expect(doc.origin).toBe("pdf-text");
    expect(doc.pages).toHaveLength(2);
    expect(doc.pages[0].text).toContain("Dengan hormat");
    expect(doc.pages[1].text).toContain("CURRICULUM VITAE");
  });

  it("sniffs file types from bytes", () => {
    expect(sniffMime(file("cv-25-degraded.jpg"))).toBe("image/jpeg");
    expect(sniffMime(file("cv-01-clean-id.pdf"))).toBe("application/pdf");
  });

  it("detects a missing text layer", () => {
    expect(hasTextLayer("   \n  ")).toBe(false);
    expect(hasTextLayer("Nama Lengkap : Siti Rahayu, Bekasi")).toBe(true);
  });
});

describe("pipeline", () => {
  it("runs end to end on a text PDF with the offline extractor", async () => {
    const r = await runPipeline(
      file("cv-03-clean-id.pdf"),
      "cv-03-clean-id.pdf",
      { textSource: new DefaultTextSource(), extractor: new HeuristicExtractor(), verifier: new EvidenceVerifier() },
      { now: new Date("2026-12-01T00:00:00Z") },
    );
    const label = JSON.parse(readFileSync(join(import.meta.dirname, "..", "dataset", "labels", "cv-03.json"), "utf8"));
    expect(r.cv.fullName.value).toBe(label.truth.fullName);
    expect(r.cv.warnings.map((w) => w.code)).toContain("TIMELINE_GAP");
    for (const job of r.cv.workHistory) expect(job.employer.evidence?.charStart).toBeTypeOf("number");
  });
});
