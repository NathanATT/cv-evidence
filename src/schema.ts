import { z } from "zod";

/** A verbatim span of source text that backs one extracted value. */
export const Evidence = z.object({
  page: z.number().int().min(1),
  quote: z.string(),
  charStart: z.number().int().optional(),
  charEnd: z.number().int().optional(),
});
export type Evidence = z.infer<typeof Evidence>;

export const Confidence = z.enum(["high", "medium", "low"]);
export type Confidence = z.infer<typeof Confidence>;

export const Field = <T extends z.ZodTypeAny>(t: T) =>
  z.object({
    value: t.nullable(),
    evidence: Evidence.nullable(),
    confidence: Confidence,
  });

export type FieldOf<T> = { value: T | null; evidence: Evidence | null; confidence: Confidence };

export const EducationLevel = z.enum(["SD", "SMP", "SMA/SMK", "D3", "S1", "S2", "other"]);
export type EducationLevel = z.infer<typeof EducationLevel>;

export const WarningCode = z.enum([
  "MISSING_REQUIRED",
  "TIMELINE_GAP",
  "TIMELINE_OVERLAP",
  "IMPLAUSIBLE_DATE",
  "UNVERIFIED_EVIDENCE",
]);
export type WarningCode = z.infer<typeof WarningCode>;

export const Warning = z.object({ code: z.string(), message: z.string() });
export type Warning = z.infer<typeof Warning>;

export const Education = z.object({
  institution: Field(z.string()),
  level: Field(EducationLevel),
  startYear: Field(z.number()),
  endYear: Field(z.number()),
});

export const Job = z.object({
  employer: Field(z.string()),
  role: Field(z.string()),
  startDate: Field(z.string()), // "YYYY-MM" or "YYYY"
  endDate: Field(z.string()), // "YYYY-MM", "YYYY" or "present"
});

/** The extraction schema. */
export const CV = z.object({
  fullName: Field(z.string()),
  dateOfBirth: Field(z.string()), // ISO 8601 date
  phone: Field(z.string()), // normalised to +62…
  email: Field(z.string()),
  city: Field(z.string()),
  languageOfDocument: z.enum(["id", "en", "mixed"]),
  education: z.array(Education),
  workHistory: z.array(Job),
  certifications: z.array(Field(z.string())),
  warnings: z.array(Warning),
});
export type CV = z.infer<typeof CV>;
export type EducationEntry = z.infer<typeof Education>;
export type JobEntry = z.infer<typeof Job>;

/** What an Extractor returns: the CV without warnings (warnings are computed by rules). */
export const ExtractedCV = CV.omit({ warnings: true });
export type ExtractedCV = z.infer<typeof ExtractedCV>;

const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const partialDate = /^\d{4}(-\d{2})?$/;

/**
 * Format checks the JSON schema sent to the model can't express. A failure here
 * triggers the single retry in the LLM adapter.
 */
export function formatIssues(cv: ExtractedCV): string[] {
  const issues: string[] = [];
  const dob = cv.dateOfBirth.value;
  if (dob !== null && !isoDate.test(dob)) issues.push(`dateOfBirth "${dob}" is not YYYY-MM-DD`);
  const phone = cv.phone.value;
  if (phone !== null && !/^\+62\d{7,13}$/.test(phone))
    issues.push(`phone "${phone}" is not normalised to +62 followed by digits`);
  cv.workHistory.forEach((job, i) => {
    const s = job.startDate.value;
    const e = job.endDate.value;
    if (s !== null && !partialDate.test(s)) issues.push(`workHistory[${i}].startDate "${s}" is not YYYY-MM or YYYY`);
    if (e !== null && e !== "present" && !partialDate.test(e))
      issues.push(`workHistory[${i}].endDate "${e}" is not YYYY-MM, YYYY or "present"`);
  });
  const all = collectFields(cv);
  for (const { path, field } of all) {
    if (field.value !== null && field.evidence === null) issues.push(`${path} has a value but no evidence`);
    if (field.value === null && field.evidence !== null) issues.push(`${path} is null but has evidence`);
  }
  return issues;
}

export type AnyField = FieldOf<unknown>;

/** Every Field in a CV with a readable path, e.g. "workHistory[1].role". */
export function collectFields(cv: ExtractedCV): { path: string; field: AnyField }[] {
  const out: { path: string; field: AnyField }[] = [];
  for (const k of ["fullName", "dateOfBirth", "phone", "email", "city"] as const) {
    out.push({ path: k, field: cv[k] });
  }
  cv.education.forEach((e, i) => {
    for (const k of ["institution", "level", "startYear", "endYear"] as const)
      out.push({ path: `education[${i}].${k}`, field: e[k] });
  });
  cv.workHistory.forEach((j, i) => {
    for (const k of ["employer", "role", "startDate", "endDate"] as const)
      out.push({ path: `workHistory[${i}].${k}`, field: j[k] });
  });
  cv.certifications.forEach((c, i) => {
    out.push({ path: `certifications[${i}]`, field: c });
  });
  return out;
}
