#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { loadEnv } from "./env.js";
import { shutdownOcr } from "./loader/ocr.js";
import { defaultDeps, runPipeline } from "./pipeline.js";
import { collectFields } from "./schema.js";
import type { PipelineResult } from "./types.js";

const USAGE = `Usage: cv-evidence extract <file> [--json] [--extractor anthropic|heuristic]

Extract structured, evidence-backed data from a CV (PDF, JPG or PNG, up to 10 MB).
  --json        print the full result as JSON
  --extractor   choose the adapter (default: anthropic if ANTHROPIC_API_KEY is set, else heuristic)`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { json: { type: "boolean" }, extractor: { type: "string" }, help: { type: "boolean", short: "h" } },
  });
  const [command, file] = positionals;
  if (values.help || command !== "extract" || !file) {
    console.error(USAGE);
    return values.help ? 0 : 2;
  }
  const bytes = new Uint8Array(readFileSync(file));
  const result = await runPipeline(bytes, basename(file), defaultDeps(values.extractor));
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else printHuman(result);
  return 0;
}

function printHuman(r: PipelineResult) {
  const { cv, meta } = r;
  console.log(
    `${meta.file}  (${meta.origin}, ${meta.extractor}/${meta.model}, ${meta.latencyMs.total} ms, $${meta.usage.costUsd.toFixed(5)})`,
  );
  console.log(`language: ${cv.languageOfDocument}\n`);
  for (const { path, field } of collectFields(cv)) {
    if (field.value === null) {
      console.log(`  ${path.padEnd(28)} —`);
      continue;
    }
    const quote = field.evidence ? `p${field.evidence.page} "${field.evidence.quote}"` : "no evidence";
    console.log(`  ${path.padEnd(28)} ${String(field.value).padEnd(32)} [${field.confidence}] ${quote}`);
  }
  console.log(cv.warnings.length ? "\nwarnings:" : "\nno warnings");
  for (const w of cv.warnings) console.log(`  ${w.code}: ${w.message}`);
}

loadEnv();
main(process.argv.slice(2))
  .then(async (code) => {
    await shutdownOcr();
    process.exitCode = code;
  })
  .catch(async (err) => {
    await shutdownOcr();
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
