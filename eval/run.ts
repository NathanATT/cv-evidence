/**
 * pnpm eval [-- --subset ci] [--extractor anthropic|heuristic] [--out eval]
 * Runs every dataset file through the pipeline, compares with dataset/labels, and writes
 * eval/results.md + eval/results.json (or <out>/...).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadEnv } from "../src/env.js";
import { type Label, Label as LabelSchema } from "../src/labels.js";
import { shutdownOcr } from "../src/loader/ocr.js";
import { defaultDeps, runPipeline } from "../src/pipeline.js";
import type { PipelineResult } from "../src/types.js";
import { CORE_FIELDS, type FileScore, RULE_CODES, scoreFile, type Tally } from "./score.js";

const ROOT = join(import.meta.dirname, "..");
const DATASET = join(ROOT, "dataset");

interface Manifest {
  seed: number;
  referenceDate: string;
  ciSubset: string[];
  files: { id: string; file: string }[];
}

interface Row {
  label: Label;
  result: PipelineResult | null;
  error?: string;
  score: FileScore | null;
}

const pct = (t: Tally) => (t.total ? t.correct / t.total : Number.NaN);
const fmtPct = (x: number) => (Number.isNaN(x) ? "–" : `${(x * 100).toFixed(1)}%`);
const sum = (ts: Tally[]): Tally =>
  ts.reduce((a, b) => ({ correct: a.correct + b.correct, total: a.total + b.total }), { correct: 0, total: 0 });
const median = (xs: number[]) => {
  if (!xs.length) return Number.NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : Number.NaN);

function aggregate(rows: Row[]) {
  const scored = rows.filter(
    (r): r is Row & { score: FileScore; result: PipelineResult } => r.score !== null && r.result !== null,
  );
  const field = (name: string) => sum(scored.map((r) => r.score.fields[name] ?? { correct: 0, total: 0 }));
  const fieldNames = [...new Set(scored.flatMap((r) => Object.keys(r.score.fields)))];
  const perField = Object.fromEntries(fieldNames.map((n) => [n, field(n)]));
  const core = sum(CORE_FIELDS.map((n) => field(n)));
  const work = sum(scored.map((r) => r.score.workEntries));
  const eduFields = sum(fieldNames.filter((n) => n.startsWith("education.")).map(field));
  const ev = scored.reduce(
    (a, r) => ({
      nonNull: a.nonNull + r.score.evidence.nonNull,
      withEvidence: a.withEvidence + r.score.evidence.withEvidence,
      quoteFound: a.quoteFound + r.score.evidence.quoteFound,
      quoteSupportsValue: a.quoteSupportsValue + r.score.evidence.quoteSupportsValue,
    }),
    { nonNull: 0, withEvidence: 0, quoteFound: 0, quoteSupportsValue: 0 },
  );
  const certs = scored.reduce(
    (a, r) => ({
      truth: a.truth + r.score.certs.truth,
      predicted: a.predicted + r.score.certs.predicted,
      matched: a.matched + r.score.certs.matched,
    }),
    { truth: 0, predicted: 0, matched: 0 },
  );
  const warn = Object.fromEntries(
    RULE_CODES.map((code) => {
      let tp = 0;
      let fp = 0;
      let fn = 0;
      for (const r of scored) {
        const e = r.score.warnings.expected.includes(code);
        const g = r.score.warnings.got.includes(code);
        if (e && g) tp++;
        else if (g) fp++;
        else if (e) fn++;
      }
      return [code, { tp, fp, fn }];
    }),
  );
  const totals = Object.values(warn).reduce((a, w) => ({ tp: a.tp + w.tp, fp: a.fp + w.fp, fn: a.fn + w.fn }), {
    tp: 0,
    fp: 0,
    fn: 0,
  });
  const lat = (origin?: string) =>
    scored.filter((r) => !origin || r.result.meta.origin === origin).map((r) => r.result.meta.latencyMs.total);
  return {
    files: rows.length,
    failed: rows.filter((r) => r.result === null).length,
    coreIdentity: core,
    workEntries: work,
    educationFields: eduFields,
    language: { correct: scored.filter((r) => r.score.languageCorrect).length, total: scored.length },
    perField,
    evidence: ev,
    certifications: certs,
    extraWorkEntries: scored.reduce((a, r) => a + r.score.extraWorkEntries, 0),
    warnings: {
      perCode: warn,
      ...totals,
      precision: totals.tp / (totals.tp + totals.fp),
      recall: totals.tp / (totals.tp + totals.fn),
    },
    unverifiedEvidenceWarnings: scored.reduce((a, r) => a + r.score.warnings.unverified, 0),
    latencyMs: {
      mean: mean(lat()),
      p50: median(lat()),
      p50TextPdf: median(lat("pdf-text")),
      p50Ocr: median(lat("ocr")),
    },
    costUsd: {
      meanPerCv: mean(scored.map((r) => r.result.meta.usage.costUsd)),
      total: scored.reduce((a, r) => a + r.result.meta.usage.costUsd, 0),
    },
  };
}
type Agg = ReturnType<typeof aggregate>;

function markdown(
  run: { extractor: string; model: string; date: string; subset: string; referenceDate: string },
  groups: Record<string, Agg>,
  rows: Row[],
): string {
  const cols = Object.keys(groups);
  const line = (name: string, f: (a: Agg) => string) => `| ${name} | ${cols.map((c) => f(groups[c])).join(" | ")} |`;
  const header = `| Metric | ${cols.join(" | ")} |\n|---|${cols.map(() => "---:").join("|")}|`;
  const evRate = (a: Agg, k: "withEvidence" | "quoteFound" | "quoteSupportsValue") => fmtPct(a.evidence[k] / a.evidence.nonNull);
  const isBaseline = run.extractor !== "anthropic";
  const out: string[] = [];
  out.push(`# Eval results\n`);
  if (isBaseline)
    out.push(
      `> **These numbers come from the default rule-based extractor (\`${run.extractor}\`), not an LLM.** The rules were written alongside the synthetic generator, so the scores are optimistic on clean files.\n`,
    );
  out.push(
    `Extractor: \`${run.extractor}\` (${run.model}) · Files: ${groups.All.files} (${run.subset}) · Run: ${run.date} · Rules "today": ${run.referenceDate}\n`,
  );
  out.push(header);
  out.push(line("Core identity fields (name, DOB, phone, email, city)", (a) => fmtPct(pct(a.coreIdentity))));
  out.push(line("Work history entries (all 4 fields right)", (a) => fmtPct(pct(a.workEntries))));
  out.push(line("Education fields", (a) => fmtPct(pct(a.educationFields))));
  out.push(line("Document language", (a) => fmtPct(pct(a.language))));
  out.push(line("Non-null fields with evidence", (a) => evRate(a, "withEvidence")));
  out.push(line("Evidence quote found in source (≥ 0.9)", (a) => evRate(a, "quoteFound")));
  out.push(line("Evidence quote found and contains the value", (a) => evRate(a, "quoteSupportsValue")));
  out.push(line("Warning precision", (a) => fmtPct(a.warnings.precision)));
  out.push(line("Warning recall", (a) => fmtPct(a.warnings.recall)));
  out.push(line("Mean latency per CV", (a) => `${(a.latencyMs.mean / 1000).toFixed(2)} s`));
  out.push(line("Mean cost per CV", (a) => `$${a.costUsd.meanPerCv.toFixed(4)}`));
  out.push("");
  out.push(
    `p50 latency: text PDFs ${(groups.All.latencyMs.p50TextPdf / 1000).toFixed(2)} s, OCR ${(groups.All.latencyMs.p50Ocr / 1000).toFixed(2)} s. Failed files: ${groups.All.failed}.\n`,
  );

  out.push(`## Per-field accuracy\n`);
  out.push(header.replace("Metric", "Field"));
  for (const name of Object.keys(groups.All.perField))
    out.push(
      line(name, (a) =>
        a.perField[name] ? `${fmtPct(pct(a.perField[name]))} (${a.perField[name].correct}/${a.perField[name].total})` : "–",
      ),
    );
  const c = groups.All.certifications;
  out.push(
    `\nCertifications: recall ${fmtPct(c.matched / c.truth)}, precision ${fmtPct(c.matched / c.predicted)}. Extra work entries (not in the label): ${groups.All.extraWorkEntries}.\n`,
  );

  out.push(`## Warnings\n`);
  out.push("| Code | TP | FP | FN |\n|---|---:|---:|---:|");
  for (const [code, w] of Object.entries(groups.All.warnings.perCode)) out.push(`| ${code} | ${w.tp} | ${w.fp} | ${w.fn} |`);
  out.push(`\nUNVERIFIED_EVIDENCE warnings raised: ${groups.All.unverifiedEvidenceWarnings}.\n`);

  out.push(`## Per file\n`);
  out.push(
    "| File | Kind | Text | Core | Work entries | Expected warnings | Got | Latency |\n|---|---|---|---:|---:|---|---|---:|",
  );
  for (const r of rows) {
    if (!r.score || !r.result) {
      out.push(`| ${r.label.id} | ${r.label.kind} | – | – | – | – | error: ${r.error} | – |`);
      continue;
    }
    const core = sum(CORE_FIELDS.map((n) => r.score!.fields[n]));
    out.push(
      `| ${r.label.id} | ${r.label.kind} | ${r.result.meta.origin} | ${core.correct}/${core.total} | ${r.score.workEntries.correct}/${r.score.workEntries.total} | ${r.score.warnings.expected.join(", ") || "–"} | ${r.score.warnings.got.join(", ") || "–"} | ${(r.result.meta.latencyMs.total / 1000).toFixed(2)} s |`,
    );
  }
  return `${out.join("\n")}\n`;
}

async function main() {
  const { values } = parseArgs({
    options: { subset: { type: "string" }, extractor: { type: "string" }, out: { type: "string" } },
  });
  const manifest = JSON.parse(readFileSync(join(DATASET, "manifest.json"), "utf8")) as Manifest;
  let files = manifest.files;
  if (values.subset === "ci") files = files.filter((f) => manifest.ciSubset.includes(f.id));
  else if (values.subset) files = files.slice(0, Number(values.subset));
  const now = new Date(`${manifest.referenceDate}T00:00:00Z`);
  const deps = defaultDeps(values.extractor);
  const outDir = values.out ? join(process.cwd(), values.out) : join(ROOT, "eval");
  mkdirSync(join(outDir, "predictions"), { recursive: true });

  const rows: Row[] = [];
  for (const f of files) {
    const label = LabelSchema.parse(JSON.parse(readFileSync(join(DATASET, "labels", `${f.id}.json`), "utf8")));
    const bytes = new Uint8Array(readFileSync(join(DATASET, "files", f.file)));
    try {
      const result = await runPipeline(bytes, f.file, deps, { now });
      const score = scoreFile(label, result.cv, result.pages);
      writeFileSync(join(outDir, "predictions", `${f.id}.json`), `${JSON.stringify({ result, score }, null, 2)}\n`);
      rows.push({ label, result, score });
      const core = sum(CORE_FIELDS.map((n) => score.fields[n]));
      console.log(
        `${f.id} ${label.kind.padEnd(12)} core ${core.correct}/${core.total} work ${score.workEntries.correct}/${score.workEntries.total} ${result.meta.latencyMs.total}ms`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`${f.id} failed: ${msg}`);
      rows.push({ label, result: null, score: null, error: msg });
    }
  }
  await shutdownOcr();

  const groups: Record<string, Agg> = { All: aggregate(rows) };
  const text = rows.filter((r) => !r.label.scanned);
  const scans = rows.filter((r) => r.label.scanned);
  if (text.length && scans.length) {
    groups["Text PDFs"] = aggregate(text);
    groups.Scans = aggregate(scans);
  }
  const model = rows.find((r) => r.result)?.result?.meta.model ?? "–";
  const run = {
    extractor: deps.extractor.name,
    model,
    date: new Date().toISOString().slice(0, 10),
    subset: values.subset === "ci" ? "CI subset" : values.subset ? `first ${values.subset}` : "full set",
    referenceDate: manifest.referenceDate,
  };
  writeFileSync(join(outDir, "results.json"), `${JSON.stringify({ run, groups }, null, 2)}\n`);
  writeFileSync(join(outDir, "results.md"), markdown(run, groups, rows));
  console.log(
    `\nCore identity ${fmtPct(pct(groups.All.coreIdentity))}, work entries ${fmtPct(pct(groups.All.workEntries))}, evidence ${fmtPct(groups.All.evidence.quoteSupportsValue / groups.All.evidence.nonNull)}, warnings P ${fmtPct(groups.All.warnings.precision)} R ${fmtPct(groups.All.warnings.recall)}`,
  );
  console.log(`Wrote ${join(outDir, "results.md")}`);
  if (groups.All.failed > 0) process.exitCode = 1;
}

loadEnv();
await main();
