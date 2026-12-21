# Eval results

> **These numbers come from the default rule-based extractor (`heuristic`), not an LLM.** The rules were written alongside the synthetic generator, so the scores are optimistic on clean files.

Extractor: `heuristic` (rules) · Files: 30 (full set) · Run: 2026-12-21 · Rules "today": 2026-12-01

| Metric | All | Text PDFs | Scans |
|---|---:|---:|---:|
| Core identity fields (name, DOB, phone, email, city) | 92.0% | 96.7% | 73.3% |
| Work history entries (all 4 fields right) | 93.0% | 100.0% | 68.8% |
| Education fields | 100.0% | 100.0% | 100.0% |
| Document language | 96.7% | 95.8% | 100.0% |
| Non-null fields with evidence | 100.0% | 100.0% | 100.0% |
| Evidence quote found in source (≥ 0.9) | 100.0% | 100.0% | 100.0% |
| Evidence quote found and contains the value | 100.0% | 100.0% | 100.0% |
| Warning precision | 80.0% | 100.0% | 33.3% |
| Warning recall | 100.0% | 100.0% | 100.0% |
| Mean latency per CV | 0.42 s | 0.04 s | 1.95 s |
| Mean cost per CV | $0.0000 | $0.0000 | $0.0000 |

p50 latency: text PDFs 0.01 s, OCR 2.17 s. Failed files: 0.

## Per-field accuracy

| Field | All | Text PDFs | Scans |
|---|---:|---:|---:|
| fullName | 86.7% (26/30) | 83.3% (20/24) | 100.0% (6/6) |
| dateOfBirth | 93.3% (28/30) | 100.0% (24/24) | 66.7% (4/6) |
| phone | 96.7% (29/30) | 100.0% (24/24) | 83.3% (5/6) |
| email | 86.7% (26/30) | 100.0% (24/24) | 33.3% (2/6) |
| city | 96.7% (29/30) | 100.0% (24/24) | 83.3% (5/6) |
| education.institution | 100.0% (68/68) | 100.0% (54/54) | 100.0% (14/14) |
| education.level | 100.0% (68/68) | 100.0% (54/54) | 100.0% (14/14) |
| education.startYear | 100.0% (68/68) | 100.0% (54/54) | 100.0% (14/14) |
| education.endYear | 100.0% (68/68) | 100.0% (54/54) | 100.0% (14/14) |
| workHistory.employer | 98.6% (70/71) | 100.0% (55/55) | 93.8% (15/16) |
| workHistory.role | 94.4% (67/71) | 100.0% (55/55) | 75.0% (12/16) |
| workHistory.startDate | 97.2% (69/71) | 100.0% (55/55) | 87.5% (14/16) |
| workHistory.endDate | 98.6% (70/71) | 100.0% (55/55) | 93.8% (15/16) |

Certifications: recall 81.4%, precision 89.7%. Extra work entries (not in the label): 1.

## Warnings

| Code | TP | FP | FN |
|---|---:|---:|---:|
| MISSING_REQUIRED | 2 | 1 | 0 |
| TIMELINE_GAP | 2 | 0 | 0 |
| TIMELINE_OVERLAP | 2 | 1 | 0 |
| IMPLAUSIBLE_DATE | 2 | 0 | 0 |

UNVERIFIED_EVIDENCE warnings raised: 0.

## Per file

| File | Kind | Text | Core | Work entries | Expected warnings | Got | Latency |
|---|---|---|---:|---:|---|---|---:|
| cv-01 | clean-id | pdf-text | 5/5 | 4/4 | – | – | 0.62 s |
| cv-02 | clean-id | pdf-text | 5/5 | 2/2 | – | – | 0.02 s |
| cv-03 | clean-id | pdf-text | 5/5 | 4/4 | TIMELINE_GAP | TIMELINE_GAP | 0.02 s |
| cv-04 | clean-id | pdf-text | 5/5 | 2/2 | – | – | 0.02 s |
| cv-05 | clean-id | pdf-text | 5/5 | 1/1 | – | – | 0.01 s |
| cv-06 | clean-id | pdf-text | 5/5 | 3/3 | IMPLAUSIBLE_DATE | IMPLAUSIBLE_DATE | 0.01 s |
| cv-07 | clean-id | pdf-text | 5/5 | 1/1 | – | – | 0.01 s |
| cv-08 | clean-id | pdf-text | 5/5 | 4/4 | – | – | 0.01 s |
| cv-09 | clean-id | pdf-text | 5/5 | 1/1 | MISSING_REQUIRED | MISSING_REQUIRED | 0.01 s |
| cv-10 | clean-id | pdf-text | 5/5 | 3/3 | – | – | 0.01 s |
| cv-11 | en | pdf-text | 4/5 | 1/1 | – | – | 0.01 s |
| cv-12 | en | pdf-text | 5/5 | 1/1 | – | – | 0.01 s |
| cv-13 | en | pdf-text | 5/5 | 2/2 | TIMELINE_OVERLAP | TIMELINE_OVERLAP | 0.01 s |
| cv-14 | en | pdf-text | 5/5 | 2/2 | – | – | 0.01 s |
| cv-15 | en | pdf-text | 4/5 | 2/2 | – | – | 0.01 s |
| cv-16 | en | pdf-text | 5/5 | 2/2 | IMPLAUSIBLE_DATE | IMPLAUSIBLE_DATE | 0.01 s |
| cv-17 | en | pdf-text | 5/5 | 3/3 | – | – | 0.01 s |
| cv-18 | en | pdf-text | 4/5 | 1/1 | – | – | 0.01 s |
| cv-19 | mixed | pdf-text | 5/5 | 2/2 | – | – | 0.01 s |
| cv-20 | mixed | pdf-text | 4/5 | 4/4 | TIMELINE_OVERLAP | TIMELINE_OVERLAP | 0.01 s |
| cv-21 | mixed | pdf-text | 5/5 | 3/3 | – | – | 0.01 s |
| cv-22 | cover-letter | pdf-text | 5/5 | 4/4 | – | – | 0.01 s |
| cv-23 | cover-letter | pdf-text | 5/5 | 2/2 | MISSING_REQUIRED | MISSING_REQUIRED | 0.01 s |
| cv-24 | cover-letter | pdf-text | 5/5 | 1/1 | – | – | 0.01 s |
| cv-25 | degraded | ocr | 4/5 | 2/3 | – | – | 2.15 s |
| cv-26 | degraded | ocr | 3/5 | 1/3 | – | MISSING_REQUIRED, TIMELINE_OVERLAP | 1.49 s |
| cv-27 | degraded | ocr | 5/5 | 4/4 | TIMELINE_GAP | TIMELINE_GAP | 1.30 s |
| cv-28 | degraded | ocr | 4/5 | 3/3 | – | – | 2.34 s |
| cv-29 | degraded | ocr | 2/5 | 0/2 | – | – | 2.23 s |
| cv-30 | degraded | ocr | 4/5 | 1/1 | – | – | 2.18 s |
