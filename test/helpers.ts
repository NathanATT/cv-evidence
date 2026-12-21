import type { ExtractedCV, FieldOf } from "../src/schema.js";

export const f = <T>(value: T | null, quote?: string, page = 1): FieldOf<T> => ({
  value,
  evidence: value === null ? null : { page, quote: quote ?? String(value) },
  confidence: "high",
});

export function cv(partial: Partial<ExtractedCV> = {}): ExtractedCV {
  return {
    fullName: f("Siti Rahayu"),
    dateOfBirth: f("1998-03-14"),
    phone: f("+6281012345678"),
    email: f("siti@example.com"),
    city: f("Bekasi"),
    languageOfDocument: "id",
    education: [{ institution: f("SMK Cahaya Abadi"), level: f("SMA/SMK" as const), startYear: f(2013), endYear: f(2016) }],
    workHistory: [],
    certifications: [],
    ...partial,
  };
}

export const job = (employer: string, start: string, end: string) => ({
  employer: f(employer),
  role: f("Satpam"),
  startDate: f(start),
  endDate: f(end),
});
