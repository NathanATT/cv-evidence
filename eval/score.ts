import { findQuote, similarity } from "../src/fuzzy.js";
import type { Label } from "../src/labels.js";
import { normCity, normOrg, normText, parseFullDate, parsePartialDate } from "../src/normalize.js";
import { type CV, collectFields } from "../src/schema.js";
import type { PageText } from "../src/types.js";
import { EVIDENCE_THRESHOLD } from "../src/verify.js";

export const RULE_CODES = ["MISSING_REQUIRED", "TIMELINE_GAP", "TIMELINE_OVERLAP", "IMPLAUSIBLE_DATE"] as const;
export const CORE_FIELDS = ["fullName", "dateOfBirth", "phone", "email", "city"] as const;

export interface Tally {
  correct: number;
  total: number;
}
const tally = (): Tally => ({ correct: 0, total: 0 });
const add = (t: Tally, ok: boolean) => {
  t.total++;
  if (ok) t.correct++;
};

export interface FileScore {
  id: string;
  fields: Record<string, Tally>;
  workEntries: Tally;
  extraWorkEntries: number;
  extraEducationEntries: number;
  certs: { truth: number; predicted: number; matched: number };
  evidence: { nonNull: number; withEvidence: number; quoteFound: number; quoteSupportsValue: number };
  warnings: { expected: string[]; got: string[]; unverified: number };
  languageCorrect: boolean;
}

const eqText = (a: string | null, b: string | null) => (a === null || b === null ? a === b : normText(a) === normText(b));
const eqOrg = (a: string | null, b: string | null) => (a === null || b === null ? a === b : normOrg(a) === normOrg(b));
const eqCity = (a: string | null, b: string | null) => (a === null || b === null ? a === b : normCity(a) === normCity(b));
const eq = <T>(a: T | null, b: T | null) => a === b;

export function scoreFile(label: Label, cv: CV, pages: PageText[]): FileScore {
  const t = label.truth;
  const fields: Record<string, Tally> = {};
  const f = (name: string) => {
    fields[name] ??= tally();
    return fields[name];
  };

  add(f("fullName"), eqText(cv.fullName.value, t.fullName));
  add(f("dateOfBirth"), eq(cv.dateOfBirth.value, t.dateOfBirth));
  add(f("phone"), eq(cv.phone.value, t.phone));
  add(f("email"), eq(cv.email.value?.toLowerCase() ?? null, t.email?.toLowerCase() ?? null));
  add(f("city"), eqCity(cv.city.value, t.city));

  // Education: align predicted entries to truth by institution name.
  const eduPred = [...cv.education];
  for (const te of t.education) {
    const i = bestMatch(
      eduPred,
      (p) => (p.institution.value ? similarity(normText(p.institution.value), normText(te.institution)) : 0),
      0.8,
    );
    const p = i >= 0 ? eduPred.splice(i, 1)[0] : null;
    add(f("education.institution"), Boolean(p && eqText(p.institution.value, te.institution)));
    add(f("education.level"), Boolean(p && p.level.value === te.level));
    add(f("education.startYear"), Boolean(p && p.startYear.value === te.startYear));
    add(f("education.endYear"), Boolean(p && p.endYear.value === te.endYear));
  }

  // Work history: align by employer name, falling back to start date.
  const workPred = [...cv.workHistory];
  const workEntries = tally();
  for (const tj of t.workHistory) {
    let i = bestMatch(workPred, (p) => (p.employer.value ? similarity(normOrg(p.employer.value), normOrg(tj.employer)) : 0), 0.8);
    if (i < 0) i = workPred.findIndex((p) => p.startDate.value === tj.startDate);
    const p = i >= 0 ? workPred.splice(i, 1)[0] : null;
    const ok = {
      employer: Boolean(p && eqOrg(p.employer.value, tj.employer)),
      role: Boolean(p && eqText(p.role.value, tj.role)),
      startDate: Boolean(p && p.startDate.value === tj.startDate),
      endDate: Boolean(p && p.endDate.value === tj.endDate),
    };
    for (const [k, v] of Object.entries(ok)) add(f(`workHistory.${k}`), v);
    add(workEntries, ok.employer && ok.role && ok.startDate && ok.endDate);
  }

  // Certifications
  const certPred = cv.certifications.map((c) => c.value).filter((v): v is string => v !== null);
  let matched = 0;
  const remaining = [...certPred];
  for (const tc of t.certifications) {
    const i = bestMatch(remaining, (p) => similarity(normText(p), normText(tc)), 0.9);
    if (i >= 0) {
      remaining.splice(i, 1);
      matched++;
    }
  }

  // Evidence
  const evidence = { nonNull: 0, withEvidence: 0, quoteFound: 0, quoteSupportsValue: 0 };
  for (const { path, field } of collectFields(cv)) {
    if (field.value === null) continue;
    evidence.nonNull++;
    if (!field.evidence) continue;
    evidence.withEvidence++;
    const page = pages.find((p) => p.page === field.evidence?.page);
    const m = page ? findQuote(field.evidence.quote, page.text) : null;
    if (!m || m.score < EVIDENCE_THRESHOLD) continue;
    evidence.quoteFound++;
    if (supports(path, field.value, field.evidence.quote)) evidence.quoteSupportsValue++;
  }

  const got = [...new Set(cv.warnings.map((w) => w.code).filter((c) => (RULE_CODES as readonly string[]).includes(c)))].sort();
  return {
    id: label.id,
    fields,
    workEntries,
    extraWorkEntries: workPred.length,
    extraEducationEntries: eduPred.length,
    certs: { truth: t.certifications.length, predicted: certPred.length, matched },
    evidence,
    warnings: {
      expected: label.expectedWarnings,
      got,
      unverified: cv.warnings.filter((w) => w.code === "UNVERIFIED_EVIDENCE").length,
    },
    languageCorrect: cv.languageOfDocument === t.languageOfDocument,
  };
}

function bestMatch<T>(xs: T[], score: (x: T) => number, min: number): number {
  let best = -1;
  let bestScore = min;
  xs.forEach((x, i) => {
    const s = score(x);
    if (s >= bestScore) {
      best = i;
      bestScore = s;
    }
  });
  return best;
}

const LEVEL_WORDS: Record<string, RegExp> = {
  SD: /\bSD\b|sekolah dasar|elementary|primary/i,
  SMP: /\bSMP\b|\bMTs\b|junior high|menengah pertama/i,
  "SMA/SMK": /\bSMA\b|\bSMK\b|\bMA\b|senior high|vocational|menengah atas|menengah kejuruan/i,
  D3: /\bD3\b|diploma|politeknik|akademi/i,
  S1: /\bS1\b|bachelor|sarjana|universitas/i,
  S2: /\bS2\b|master|magister/i,
};

const DATE_TOKEN = /(?:[A-Za-z]{3,9}\.?\s+(?:19|20)\d{2}|\d{1,2}\/(?:19|20)\d{2}|(?:19|20)\d{2}-\d{2}|\b(?:19|20)\d{2}\b)/g;

/** Does the quote actually contain the extracted value (allowing for normalisation)? */
export function supports(path: string, value: unknown, quote: string): boolean {
  const field = path.replace(/\[\d+\]/g, "");
  const v = String(value);
  switch (field) {
    case "phone": {
      const digits = quote.replace(/\D/g, "");
      return digits.includes(v.replace(/^\+62/, ""));
    }
    case "dateOfBirth":
      return parseFullDate(quote) === v;
    case "workHistory.startDate":
    case "workHistory.endDate": {
      if (v === "present") return parsePartialDate(quote) === "present" || /sekarang|present|saat ini|now/i.test(quote);
      const tokens = (quote.match(DATE_TOKEN) ?? []).map((t) => parsePartialDate(t));
      return tokens.includes(v);
    }
    case "education.startYear":
    case "education.endYear":
      return quote.includes(v);
    case "education.level":
      return v === "other" || (LEVEL_WORDS[v]?.test(quote) ?? false);
    case "email":
      return quote.toLowerCase().includes(v.toLowerCase());
    default: {
      const m = findQuote(v, quote);
      return Boolean(m && m.score >= EVIDENCE_THRESHOLD);
    }
  }
}
