/** Deterministic normalisers shared by the extractors, the verifier and the eval. */

const MONTHS: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  peb: 2,
  pebruari: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  agus: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  nop: 11,
  november: 11,
  nopember: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

export function monthFromName(name: string): number | null {
  return MONTHS[name.toLowerCase().replace(/\.$/, "")] ?? null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Normalise an Indonesian phone number to +62XXXXXXXX, or null if it doesn't look like one. */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  let national: string;
  if (digits.startsWith("62")) national = digits.slice(2);
  else if (digits.startsWith("0")) national = digits.slice(1);
  else if (digits.startsWith("8")) national = digits;
  else return null;
  if (national.length < 8 || national.length > 13) return null;
  return `+62${national}`;
}

/** Parse a full date in common ID/EN formats into YYYY-MM-DD. */
export function parseFullDate(raw: string): string | null {
  const s = raw.trim();
  let m = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
  if (m) return valid(+m[3], +m[2], +m[1]); // DD/MM/YYYY (ID and most non-US usage)
  m = s.match(/\b(\d{1,2})\s+([A-Za-z]+)\.?,?\s+(\d{4})\b/);
  if (m) {
    const mo = monthFromName(m[2]);
    if (mo) return valid(+m[3], mo, +m[1]);
  }
  m = s.match(/\b([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m) {
    const mo = monthFromName(m[1]);
    if (mo) return valid(+m[3], mo, +m[2]);
  }
  return null;
}

function valid(y: number, mo: number, d: number): string | null {
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

const PRESENT = /\b(present|now|current|sekarang|saat ini|kini)\b/i;

/** Parse a month-level date ("Mar 2019", "03/2019", "Maret 2019", "2019") to YYYY-MM / YYYY / "present". */
export function parsePartialDate(raw: string): string | null {
  const s = raw.trim();
  if (PRESENT.test(s)) return "present";
  let m = s.match(/\b(\d{4})-(\d{1,2})\b/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${pad(+m[2])}`;
  m = s.match(/\b(\d{1,2})[/.-](\d{4})\b/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${pad(+m[1])}`;
  m = s.match(/\b([A-Za-z]+)\.?\s+(\d{4})\b/);
  if (m) {
    const mo = monthFromName(m[1]);
    if (mo) return `${m[2]}-${pad(mo)}`;
  }
  m = s.match(/\b(19|20)\d{2}\b/);
  if (m) return m[0];
  return null;
}

/** Month index (year*12 + month-1) for a partial date; year-only dates use January (start) or December (end). */
export function monthIndex(d: string, now: Date, side: "start" | "end"): number | null {
  if (d === "present") return now.getUTCFullYear() * 12 + now.getUTCMonth();
  const m = d.match(/^(\d{4})(?:-(\d{2}))?/);
  if (!m) return null;
  const y = +m[1];
  const mo = m[2] ? +m[2] : side === "start" ? 1 : 12;
  return y * 12 + (mo - 1);
}

/** Lowercase, strip accents and punctuation, collapse whitespace. */
export function normText(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}@.+]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ORG_NOISE = /\b(pt|cv|tbk|ud|persero|indonesia)\b\.?/g;
export function normOrg(s: string): string {
  return normText(s).replace(/\./g, " ").replace(ORG_NOISE, " ").replace(/\s+/g, " ").trim();
}

const CITY_NOISE = /\b(kota|kabupaten|kab|city|regency|dki)\b\.?/g;
export function normCity(s: string): string {
  return normText(s).replace(/\./g, " ").replace(CITY_NOISE, " ").replace(/\s+/g, " ").trim();
}
