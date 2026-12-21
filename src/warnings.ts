import { monthIndex } from "./normalize.js";
import type { ExtractedCV, Warning } from "./schema.js";

export interface RuleOptions {
  /** Reference "today" for future-date checks and "present". */
  now?: Date;
  /** Gap between consecutive jobs that triggers TIMELINE_GAP, in months. */
  maxGapMonths?: number;
  /** Overlap tolerated at a job change (end and start in the same month), in months. */
  overlapToleranceMonths?: number;
}

interface Span {
  label: string;
  start: number;
  end: number;
}

const ADVANCED_LEVELS = new Set(["SMA/SMK", "D3", "S1", "S2"]);

/**
 * Deterministic warnings. They run on extracted values only, so they are
 * cheap, testable and explainable.
 */
export function ruleWarnings(cv: ExtractedCV, opts: RuleOptions = {}): Warning[] {
  const now = opts.now ?? new Date();
  const maxGap = opts.maxGapMonths ?? 12;
  const tolerance = opts.overlapToleranceMonths ?? 1;
  const out: Warning[] = [];

  // MISSING_REQUIRED
  const missing: string[] = [];
  if (cv.fullName.value === null) missing.push("name");
  if (cv.phone.value === null) missing.push("phone");
  if (cv.education.length === 0) missing.push("education");
  if (missing.length) out.push({ code: "MISSING_REQUIRED", message: `Missing required: ${missing.join(", ")}` });

  // Work spans
  const spans: Span[] = [];
  for (const job of cv.workHistory) {
    const s = job.startDate.value;
    if (s === null) continue;
    const start = monthIndex(s, now, "start");
    const e = job.endDate.value ?? "present";
    const end = monthIndex(e, now, "end");
    if (start === null || end === null) continue;
    spans.push({ label: job.employer.value ?? job.role.value ?? "a job", start, end });
  }
  spans.sort((a, b) => a.start - b.start);

  // TIMELINE_GAP and TIMELINE_OVERLAP (all roles are treated as full-time)
  let latest: Span | null = null;
  for (const span of spans) {
    if (latest) {
      const gap = span.start - latest.end - 1;
      const overlap = latest.end - span.start + 1;
      if (gap > maxGap) {
        out.push({
          code: "TIMELINE_GAP",
          message: `${gap} months between ${latest.label} and ${span.label}`,
        });
      } else if (overlap > tolerance) {
        out.push({
          code: "TIMELINE_OVERLAP",
          message: `${span.label} overlaps ${latest.label} by ${overlap} months`,
        });
      }
    }
    if (!latest || span.end > latest.end) latest = span;
  }

  // IMPLAUSIBLE_DATE
  const nowIdx = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const dob = cv.dateOfBirth.value?.match(/^(\d{4})/);
  const birthYear = dob ? +dob[1] : null;
  const implausible: string[] = [];
  if (birthYear !== null && birthYear > now.getUTCFullYear()) implausible.push("date of birth is in the future");
  for (const ed of cv.education) {
    const name = ed.institution.value ?? "an education entry";
    const s = ed.startYear.value;
    const e = ed.endYear.value;
    if (birthYear !== null && s !== null) {
      const minAge = ed.level.value && ADVANCED_LEVELS.has(ed.level.value) ? 12 : 5;
      if (s - birthYear < minAge) implausible.push(`${name} starts at age ${s - birthYear}`);
    }
    if (e !== null && e > now.getUTCFullYear()) implausible.push(`${name} ends in the future (${e})`);
    if (s !== null && e !== null && e < s) implausible.push(`${name} ends before it starts`);
  }
  for (const job of cv.workHistory) {
    const name = job.employer.value ?? "a job";
    const s = job.startDate.value;
    const e = job.endDate.value;
    if (s && birthYear !== null) {
      const sy = +s.slice(0, 4);
      if (sy - birthYear < 12) implausible.push(`${name} starts at age ${sy - birthYear}`);
    }
    if (s && s !== "present") {
      const si = monthIndex(s, now, "start");
      if (si !== null && si > nowIdx) implausible.push(`${name} starts in the future (${s})`);
    }
    if (e && e !== "present") {
      const ei = monthIndex(e, now, "start");
      if (ei !== null && ei > nowIdx) implausible.push(`${name} ends in the future (${e})`);
    }
  }
  for (const msg of implausible) out.push({ code: "IMPLAUSIBLE_DATE", message: msg });

  return out;
}
