import type { PageText } from "../types.js";

export const SYSTEM_PROMPT = `You extract structured data from CVs (résumés) written in Bahasa Indonesia, English or a mix of both, for recruiters who must be able to check every value against the source.

Rules:
1. Only extract what the text states. Never infer, guess or fill in a value that is not written in the text. If a field is not present, set value to null, evidence to null and confidence to "low".
2. Every non-null value needs evidence: the page number and a quote copied character-for-character from that page. The quote must be a single contiguous span of the page text (it may include the field's label, e.g. "Tanggal Lahir : 13-07-2001"), short (under 120 characters), and must contain the value as written. Do not paraphrase, translate, fix typos or join text from different places in a quote.
3. Normalise values (not quotes):
   - phone: "+62" followed by digits only, dropping the leading 0 (e.g. "0812-3456-7890" -> "+6281234567890").
   - dateOfBirth: YYYY-MM-DD. Numeric dates are day/month/year.
   - workHistory startDate/endDate: "YYYY-MM", or "YYYY" if only the year is written. Use "present" for "sekarang", "saat ini", "present", "now".
   - education startYear/endYear: numbers.
   - education level: SD (primary), SMP (junior high), "SMA/SMK" (senior or vocational high school), D3 (diploma, politeknik/akademi), S1 (bachelor), S2 (master), otherwise "other".
   - Keep names, employers, roles, institutions and certifications exactly as written (same spelling and language).
4. city is where the candidate lives now (domicile / address), not the place of birth and not a city mentioned in a cover letter.
5. A cover letter may come before the CV. The company being applied to is not part of the work history. Only list jobs the candidate actually held.
6. languageOfDocument: "id" if the document is in Indonesian, "en" if in English, "mixed" if both languages are used substantially (e.g. English headings with Indonesian content, or an English cover letter with an Indonesian CV).
7. confidence: "high" when the value is stated clearly, "medium" when the text is noisy (e.g. OCR errors) or the layout makes the reading uncertain, "low" when unsure.
8. List education and work history in the order they appear.`;

export function userPrompt(pages: PageText[]): string {
  const body = pages.map((p) => `<page number="${p.page}">\n${p.text}\n</page>`).join("\n");
  return `Extract the CV below. The text may come from OCR and contain recognition errors; quote it as it is.\n\n<document>\n${body}\n</document>`;
}
