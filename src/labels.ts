import { z } from "zod";
import { EducationLevel, type ExtractedCV } from "./schema.js";

/** Ground-truth label for one dataset file (values only; evidence is checked against the source instead). */
export const Label = z.object({
  id: z.string(),
  file: z.string(),
  kind: z.enum(["clean-id", "en", "mixed", "cover-letter", "degraded"]),
  scanned: z.boolean(),
  template: z.string(),
  planted: z.array(z.string()),
  expectedWarnings: z.array(z.string()),
  truth: z.object({
    fullName: z.string().nullable(),
    dateOfBirth: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    city: z.string().nullable(),
    languageOfDocument: z.enum(["id", "en", "mixed"]),
    education: z.array(z.object({ institution: z.string(), level: EducationLevel, startYear: z.number(), endYear: z.number() })),
    workHistory: z.array(z.object({ employer: z.string(), role: z.string(), startDate: z.string(), endDate: z.string() })),
    certifications: z.array(z.string()),
  }),
});
export type Label = z.infer<typeof Label>;

const f = <T>(value: T | null) => ({ value, evidence: null, confidence: "high" as const });

/** Wrap label values as an ExtractedCV (no evidence), e.g. to run the warning rules on ground truth. */
export function labelToCV(t: Label["truth"]): ExtractedCV {
  return {
    fullName: f(t.fullName),
    dateOfBirth: f(t.dateOfBirth),
    phone: f(t.phone),
    email: f(t.email),
    city: f(t.city),
    languageOfDocument: t.languageOfDocument,
    education: t.education.map((e) => ({
      institution: f(e.institution),
      level: f(e.level),
      startYear: f(e.startYear),
      endYear: f(e.endYear),
    })),
    workHistory: t.workHistory.map((j) => ({
      employer: f(j.employer),
      role: f(j.role),
      startDate: f(j.startDate),
      endDate: f(j.endDate),
    })),
    certifications: t.certifications.map((c) => f(c)),
  };
}
