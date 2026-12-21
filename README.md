# cv-evidence

**Turn messy CVs into structured JSON where every field links back to the exact text it came from.**

Clean PDFs, phone-photo scans, Bahasa Indonesia or English, cover letter stapled to the front: `cv-evidence` reads them, extracts a fixed schema, and attaches a verbatim quote (page and character offsets) to every value so a recruiter can check it in one click. Quotes that can't be found in the source are flagged instead of trusted.

<!-- Screenshot and 90-second video: add after the first deploy. -->
> Screenshot, live demo link and video: coming with the first deploy.

## Why

Hiring for frontline jobs (cleaning, security, warehouse, F&B) means reading a lot of CVs:

- **Reading past experience takes the most time.** Every CV gets read by hand.
- **CVs have no standard format.** Phone scans, design-tool templates, a cover letter and CV in one PDF, mixed languages. Template parsers break.
- **A reader needs to verify, not just read.** An extracted answer with no trail back to the source can't be trusted, so every value here carries its quote.

## No LLM needed

Everything works out of the box with **no API key and no paid service**: the CLI, the API, the demo page and `pnpm eval` all use the built-in rule-based extractor (`heuristic`) by default. Text PDFs are read directly and scans go through local OCR.

An LLM extractor is included as an **optional** mode. It switches on only if you put an `ANTHROPIC_API_KEY` in your own `.env`. It is written and unit-tested against a fake client, but it has not been run against the real API, so it has no eval numbers yet.

## Eval results

> **Read this first:** these numbers are for the default **rule-based extractor** (`heuristic`), not an LLM. The rules were written alongside the synthetic generator, so the scores are optimistic on the clean files. The gap between text PDFs and scans is the more honest signal.

30 synthetic CVs, `pnpm eval` (default rule-based extractor), run 2026-12-21. Full breakdown, per field and per file: [eval/results.md](eval/results.md).

| Metric                                                |          All |   Text PDFs |        Scans |
| ----------------------------------------------------- | -----------: | ----------: | -----------: |
| Core identity fields (name, DOB, phone, email, city)  |        92.0% |       96.7% |        73.3% |
| Work history entries (all 4 fields right)             |        93.0% |      100.0% |        68.8% |
| Education fields                                      |       100.0% |      100.0% |       100.0% |
| Document language                                     |        96.7% |       95.8% |       100.0% |
| Evidence quote found in source and contains the value |       100.0% |      100.0% |       100.0% |
| Warning precision / recall                            | 80.0% / 100% | 100% / 100% | 33.3% / 100% |
| Mean latency per CV                                   |       0.45 s |      0.04 s |       2.08 s |
| Cost per CV                                           |           $0 |          $0 |           $0 |

The evidence score is 100% by construction for the rule-based extractor (it quotes the line it parsed). It matters most in the optional LLM mode, where quotes can be invented; the verifier and the eval both check them.

**Targets:** ≥ 90% core identity, ≥ 75% work history entries, 100% of non-null fields with evidence and ≥ 95% of quotes containing the value; p50 under 8 s for a text PDF and 20 s for a scan. In the optional LLM mode, cost should stay under US$0.01 per CV.

## How it works

```
file → loader (pdf text | OCR) → page-tagged text → Extractor (rules by default, optional LLM) → evidence verifier → rule-based warnings → result
```

| Stage                 | What it does                                                                                                                                                                                                                                                                                                                              | Code                               |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Loader (`TextSource`) | Reads the PDF text layer with `pdfjs-dist`. Pages with no text layer are rendered and OCR'd with `tesseract.js` (`ind+eng`); JPG/PNG go straight to OCR after a median filter and contrast stretch.                                                                                                                                       | [src/loader](src/loader)           |
| Extractor (port)      | `HeuristicExtractor` (default) parses labels, dates and sections with rules and quotes the exact line it used. `AnthropicExtractor` (optional) asks an LLM for structured output validated by Zod, normalises phone numbers and dates, and retries once with the validation errors; its prompt forbids guessing, so missing means `null`. | [src/extractor](src/extractor)     |
| Verifier (`Verifier`) | Fuzzy-matches each quote against the page (≥ 0.9, tolerant of OCR noise). Verified quotes get exact `charStart`/`charEnd`; anything else drops to `low` confidence with an `UNVERIFIED_EVIDENCE` warning.                                                                                                                                 | [src/verify.ts](src/verify.ts)     |
| Warnings              | Deterministic rules: `MISSING_REQUIRED`, `TIMELINE_GAP`, `TIMELINE_OVERLAP`, `IMPLAUSIBLE_DATE`.                                                                                                                                                                                                                                          | [src/warnings.ts](src/warnings.ts) |

`TextSource`, `Extractor` and `Verifier` are interfaces ([src/types.ts](src/types.ts)), so swapping the OCR engine or the LLM provider is a one-file change. The schema ([src/schema.ts](src/schema.ts)) is shared by the LLM output, the API and the eval.

## Quick start

Requires Node 22+ and pnpm.

```bash
pnpm install
pnpm test                     # unit tests
pnpm cv-evidence extract dataset/files/cv-22-cover-letter.pdf
pnpm cv-evidence extract dataset/files/cv-25-degraded.jpg --json
pnpm eval                     # full eval → eval/results.md, eval/results.json
pnpm dev                      # API + demo page on http://localhost:3000
```

That's all you need. To try the optional LLM mode, copy `.env.example` to `.env` and add `ANTHROPIC_API_KEY`; it switches on automatically. `--extractor heuristic|anthropic` (CLI, eval) or `CV_EXTRACTOR` (API) picks a mode explicitly.

### CLI

```
cv-evidence extract <file> [--json] [--extractor anthropic|heuristic]
```

### HTTP

`POST /extract` with `multipart/form-data`, field `file` (PDF, JPG or PNG, ≤ 10 MB). Returns `{ cv, pages, meta }`: the CV with evidence and warnings, the page text the offsets refer to, and latency, token usage and cost. Limited to 10 requests per IP per hour. `GET /` serves the demo page.

```bash
curl -F file=@dataset/files/cv-13-en.pdf http://localhost:3000/extract
```

### Demo page

Upload a file or pick a synthetic sample. Fields are on the left, source text on the right; click a field to highlight its quote. Unverified quotes say so.

## Dataset

30 CVs generated from a fixed seed by [scripts/generate-dataset.ts](scripts/generate-dataset.ts) (`pnpm generate`, byte-for-byte reproducible on the same platform). Labels are ground truth by construction, in [dataset/labels](dataset/labels).

| Kind                                  | Files | Notes                                                                                                                                                              |
| ------------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clean Indonesian PDFs                 |    10 | four layouts: classic label/value, two-column sidebar, narrative paragraph, simple list                                                                            |
| English PDFs                          |     8 | same layouts in English                                                                                                                                            |
| Mixed language or with a cover letter |     6 | English headings over Indonesian content and the reverse; cover letters (one in English before an Indonesian CV) that name another company and city as distractors |
| Degraded scans                        |     6 | rendered to image, rotated 1–3.5°, blurred, noised, JPEG quality ~30; three JPGs and three image-only PDFs                                                         |

Formats vary per file: dates as `Maret 2019`, `Mar 2019`, `03/2019`; ranges with `-`, `s/d` or `to`; phone numbers in five shapes. Eight files carry planted issues (two each of gaps, overlaps, impossible dates and missing required fields). The generator only keeps a profile when the warning rules, run on its ground truth, return exactly the planted codes, so clean files can't trip a rule by accident; a unit test re-checks this.

Labels were spot-checked by reading rendered pages against their label files (cv-04, cv-22, cv-27 and the loader output for cv-28 and cv-29).

## Limitations and failure analysis

What breaks today, from the eval run and from reading the predictions:

- **The optional LLM mode hasn't been run yet.** The adapter, prompt, structured-output schema and retry are written and unit-tested against a fake client, but no real API call has been made. Its accuracy, quote faithfulness, latency and cost are unknown until `pnpm eval` runs with a key.
- **OCR on two-column layouts interleaves the columns.** On the scanned sidebar CV (cv-29), Tesseract reads across both columns, so the date of birth, email and city land next to unrelated text and the rule-based extractor misses them. Reading order is lost before any extractor sees the text.
- **OCR misreads that break exact fields.** `example.net` became `exampie.net`; `gilang.triyono19` became `triyonol9`. Character-level errors in emails and phone numbers make an exact-match field wrong even when the reading is "close". The evidence check tolerates this (fuzzy ≥ 0.9); the value itself does not.
- **Warnings inherit extraction errors.** On scans, warning precision falls to 33%: a missed phone number becomes a `MISSING_REQUIRED`, and a misread date becomes a `TIMELINE_OVERLAP`. Rules are only as good as the dates they get.
- **The rule-based name finder is brittle.** On sidebar layouts it takes the first Title Case line, which is sometimes a certification ("Customer Service Certificate"), costing 4 of 30 names.
- **The synthetic data is easier than real CVs.** Four layouts, one font, Latin script, consistent sections. The scan degradation is mild (no perspective, shadows, folds or handwriting). Real CVs will score lower; the gap between "Text PDFs" and "Scans" above is the more honest signal.
- **Rules simplify.** Every role is treated as full-time (the schema has no employment type), so a part-time job overlapping a full-time one is flagged. Month precision only.

## Privacy and synthetic data

- **No real candidate data, ever.** Every name, school and employer in `dataset/` is assembled at random from invented word lists; any resemblance to a real person or organisation is coincidental. Phone numbers use the 0810 prefix, which we believe no Indonesian operator assigns, and emails use the reserved `example.com/.net/.org` domains.
- **Uploads aren't stored.** The API processes files in memory and discards them after the response; nothing is written to disk. The demo page says so.
- **Keys come from the environment only.** `.env.example` is committed, `.env` is ignored.
- In the optional LLM mode, CV text is sent to the model provider. Don't send real CVs through a deployment you don't control.

## Design choices

- **Default extractor:** rule-based, so the project runs with no key and no spend. Tests, CI and the eval all use it.
- **Optional LLM mode:** Anthropic, behind the `Extractor` port, on only when `ANTHROPIC_API_KEY` is set. Default model `claude-haiku-5-5` to keep cost under US$0.01 per CV; override with `CV_MODEL`. Prices used for the cost column are in [src/extractor/anthropic.ts](src/extractor/anthropic.ts).
- **`IMPLAUSIBLE_DATE`:** "starts before age 12" applies to work and to senior high school or above; primary and junior high only need age 5+, since SD normally starts at 6. Also flags anything starting or ending after "today", a future date of birth, and education ending before it starts.
- **Gaps and overlaps:** a gap is more than 12 empty months after the latest end date so far; an overlap of one month (handover) is tolerated.
- **Dates:** work dates are `YYYY-MM` (or `YYYY` if only the year is written) or `present`.
- **"Today" in the eval** is fixed at 2026-12-01 (the dataset's reference date), so results never drift.
- **Evidence offsets** are computed by the verifier, not trusted from the model. The verifier also corrects a wrong page number if the quote is on another page.
- **Evidence validity** is reported two ways: the quote is found in the source, and the quote is found _and_ contains the extracted value.
- **OCR language data** comes from the `@tesseract.js-data/ind` and `/eng` npm packages, so OCR works offline and reproducibly.
- **Lint and format:** Biome. Tests: Vitest.

## Deploying

`api/index.ts` exports the Hono app as a Web-standard handler for Vercel. It hasn't been deployed yet. No environment variables are needed; set `ANTHROPIC_API_KEY` only if you want the LLM mode. The rate limiter is in memory, so it limits per instance; use a shared store (for example Upstash) if the demo gets real traffic. OCR on serverless is slow on a cold start.

## What I'd do next

- Bounding-box evidence overlay on the original image, not just the text
- KTP (ID card) extraction with field-level masking
- Matching candidates against a job order ("fits a Bekasi security role, 20–30 y/o")
- Running the optional LLM mode on the eval set and comparing it with the rules

## Project layout

```
src/            pipeline, schema, loader, extractors, verifier, rules, CLI, API
public/         demo page
api/            Vercel entry point
scripts/        synthetic dataset generator
dataset/        30 synthetic CVs, labels, manifest
eval/           eval runner, scoring, results.md, results.json, predictions/
test/           unit tests
```

## Author and licence

Built by Nathan Andrew Tionardi. MIT licence, see [LICENSE](LICENSE).
