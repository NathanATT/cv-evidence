import { normalizePhone, parseFullDate, parsePartialDate } from "../normalize.js";
import type { EducationEntry, EducationLevel, ExtractedCV, FieldOf, JobEntry } from "../schema.js";
import type { ExtractionResult, Extractor, PageText } from "../types.js";

/**
 * The default extractor: label and pattern matching, no model. It needs no API key,
 * so the whole pipeline and the eval run offline, for free, and in CI. It was written
 * alongside the synthetic generator, so treat its scores as optimistic.
 */
export class HeuristicExtractor implements Extractor {
  readonly name = "heuristic";

  async extract(pages: PageText[]): Promise<ExtractionResult> {
    return { cv: extractHeuristic(pages), usage: { inputTokens: 0, outputTokens: 0, costUsd: 0 }, attempts: 1, model: "rules" };
  }
}

interface Line {
  page: number;
  text: string;
}

const none = <T>(): FieldOf<T> => ({ value: null, evidence: null, confidence: "low" });
const got = <T>(value: T, line: Line, quote: string, confidence: "high" | "medium" = "high"): FieldOf<T> => ({
  value,
  evidence: { page: line.page, quote },
  confidence,
});

const COVER_HINTS = /(dengan hormat|kepada yth|perihal\s*:|dear sir|dear madam|to the hr|hormat saya|yours faithfully)/i;
const HEADINGS =
  /^(curriculum vitae|resume|riwayat hidup|daftar riwayat hidup|data pribadi|personal details|kontak|contact|tanggal lahir|date of birth|profil|profile|pendidikan|education|riwayat pendidikan|pengalaman kerja|work experience|work history|riwayat pekerjaan|sertifikat.*|certific.*|keahlian|skills|pelatihan.*)$/i;

function linesOf(pages: PageText[]): Line[] {
  // Drop cover-letter pages when the document has other pages.
  const keep = pages.length > 1 ? pages.filter((p) => !COVER_HINTS.test(p.text)) : pages;
  const use = keep.length ? keep : pages;
  return use.flatMap((p) =>
    p.text
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean)
      .map((text) => ({ page: p.page, text })),
  );
}

/** Value after "Label :" or "Label:" on a line. Returns the exact value substring. */
function labelled(lines: Line[], label: RegExp): { line: Line; value: string } | null {
  for (const line of lines) {
    const m = line.text.match(new RegExp(`^(?:${label.source})\\s*[:.]\\s*(.+)$`, "i"));
    if (m) return { line, value: m[1].trim() };
  }
  return null;
}

/** Text of the line following a heading line. */
function afterHeading(lines: Line[], heading: RegExp): Line | null {
  const i = lines.findIndex((l) => heading.test(l.text));
  return i >= 0 && i + 1 < lines.length ? lines[i + 1] : null;
}

export function extractHeuristic(pages: PageText[]): ExtractedCV {
  const lines = linesOf(pages);
  const all = lines.map((l) => l.text).join("\n");

  // Email
  let email = none<string>();
  for (const line of lines) {
    const m = line.text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
    if (m) {
      email = got(m[0].toLowerCase(), line, m[0]);
      break;
    }
  }

  // Phone
  let phone = none<string>();
  for (const line of lines) {
    const m = line.text.match(/(?:\(\+62\)|\+62|\b62|\b0)\s?8[\d\s-]{7,16}\d/);
    if (m) {
      const n = normalizePhone(m[0]);
      if (n) {
        phone = got(n, line, m[0]);
        break;
      }
    }
  }

  // Name
  let fullName = none<string>();
  const nameLab = labelled(lines, /nama lengkap|nama|full name|name/);
  if (nameLab) fullName = got(nameLab.value, nameLab.line, nameLab.value);
  else {
    for (const line of lines) {
      const m = line.text.match(/(?:nama saya|my name is)\s+([^,.]+)/i);
      if (m) {
        fullName = got(m[1].trim(), line, m[1].trim());
        break;
      }
    }
  }
  if (fullName.value === null) {
    const cand = lines.find(
      (l) => /^[A-Z][a-z]+(?: [A-Z][a-z]+){1,3}$/.test(l.text) && !HEADINGS.test(l.text) && !/indonesia/i.test(l.text),
    );
    if (cand) fullName = got(cand.text, cand, cand.text, "medium");
  }

  // Date of birth
  let dateOfBirth = none<string>();
  const dobLab = labelled(
    lines,
    /tempat,? tanggal lahir|tempat, tgl lahir|tanggal lahir|place,? date of birth|date of birth|tgl\.? lahir/,
  );
  const dobCandidates: Line[] = [];
  if (dobLab) dobCandidates.push(dobLab.line);
  for (const l of lines) if (/(pada tanggal|lahir di|born in)/i.test(l.text)) dobCandidates.push(l);
  const dobHead = afterHeading(lines, /^(tanggal lahir|date of birth)$/i);
  if (dobHead) dobCandidates.push(dobHead);
  for (const l of dobCandidates) {
    const iso = parseFullDate(l.text);
    if (iso) {
      dateOfBirth = got(iso, l, dateQuote(l.text) ?? l.text);
      break;
    }
  }
  if (dateOfBirth.value === null) {
    // narrative text may wrap the date across lines
    const joined = all.replace(/\n/g, " ");
    const m = joined.match(/(?:pada tanggal|born in [^,]+ on)\s+([^.]+?\d{4})/i);
    const iso = m ? parseFullDate(m[1]) : null;
    const line = m ? lines.find((l) => l.text.includes(m[1].split(" ")[0])) : undefined;
    if (iso && line && m) dateOfBirth = got(iso, line, m[1], "medium");
  }

  // City (domicile)
  let city = none<string>();
  const addr = labelled(lines, /alamat|address|domisili/);
  if (addr) {
    const parts = addr.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) city = got(last.replace(/\.$/, ""), addr.line, addr.value);
  } else {
    const joined = lines.map((l) => l.text).join(" ");
    const m = joined.match(/(?:berdomisili di|tinggal di|live at|living in)\s+(.*?),\s*([A-Z][A-Za-z ]+?)\.(?:\s|$)/);
    if (m) {
      const line = lines.find((l) => l.text.includes(m[2])) ?? lines[0];
      city = got(m[2].trim(), line, m[2].trim(), "medium");
    } else {
      const l = lines.find((x) => /^[A-Z][A-Za-z ]+, Indonesia$/.test(x.text));
      if (l) city = got(l.text.split(",")[0], l, l.text, "medium");
    }
  }

  return {
    fullName,
    dateOfBirth,
    phone,
    email,
    city,
    languageOfDocument: language(pages.map((p) => p.text).join("\n")),
    education: education(lines),
    workHistory: work(lines),
    certifications: certifications(lines),
  };
}

function dateQuote(text: string): string | null {
  const re = [
    /\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/,
    /\d{1,2}\s+[A-Za-z]+\s+\d{4}/,
    /[A-Za-z]+\s+\d{1,2},\s+\d{4}/,
    /\d{4}-\d{2}-\d{2}/,
  ];
  for (const r of re) {
    const m = text.match(r);
    if (m && parseFullDate(m[0])) return m[0];
  }
  return null;
}

const ID_WORDS =
  /\b(dan|di|yang|saya|dengan|pengalaman|pendidikan|lahir|alamat|sekarang|posisi|jurusan|sertifikat|kerja|pelatihan|bekerja)\b/gi;
const EN_WORDS =
  /\b(and|the|with|experience|education|birth|address|present|position|work|certificates?|skills|profile|training|school)\b/gi;

export function language(text: string): "id" | "en" | "mixed" {
  const id = (text.match(ID_WORDS) ?? []).length;
  const en = (text.match(EN_WORDS) ?? []).length;
  if (id === 0 && en === 0) return "id";
  const lo = Math.min(id, en);
  const hi = Math.max(id, en);
  if (lo / hi > 0.3) return "mixed";
  return id >= en ? "id" : "en";
}

const SCHOOL = /\b(SD|SMP|SMA|SMK|MA|MTs|Politeknik|Akademi|Universitas|Institut|Sekolah Tinggi)\b[^(,|]*/;
const YEARS = /\b((?:19|20)\d{2})\s*(?:-|–|s\/d|to|sampai)\s*((?:19|20)\d{2})\b/;

function levelOf(name: string): EducationLevel {
  if (/^SD\b/.test(name)) return "SD";
  if (/^(SMP|MTs)\b/.test(name)) return "SMP";
  if (/^(SMA|SMK|MA)\b/.test(name)) return "SMA/SMK";
  if (/^(Politeknik|Akademi)\b/.test(name) || /\bD3\b/.test(name)) return "D3";
  if (/^(Universitas|Institut|Sekolah Tinggi)\b/.test(name)) return "S1";
  return "other";
}

function education(lines: Line[]): EducationEntry[] {
  const out: EducationEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const y = l.text.match(YEARS);
    if (!y) continue;
    let school = l.text.match(SCHOOL);
    let schoolLine = l;
    if (!school && i > 0) {
      school = lines[i - 1].text.match(SCHOOL);
      schoolLine = lines[i - 1];
    }
    if (!school) continue;
    const name = school[0].replace(/\s*[:(].*$/, "").trim();
    out.push({
      institution: got(name, schoolLine, name),
      level: got(levelOf(name), schoolLine, name, "medium"),
      startYear: got(+y[1], l, y[0]),
      endYear: got(+y[2], l, y[0]),
    });
  }
  return out;
}

const MONTH_TOKEN = "(?:[A-Za-z]{3,9}\\.?\\s+(?:19|20)\\d{2}|\\d{1,2}/(?:19|20)\\d{2}|(?:19|20)\\d{2}-\\d{2})";
const END_TOKEN = `(?:${MONTH_TOKEN}|Sekarang|Present|Saat ini|Now)`;
const RANGE = new RegExp(`(${MONTH_TOKEN})\\s*(?:-|–|s/d|to|sampai)\\s*(${END_TOKEN})`, "i");
const EMPLOYER = /\b(?:PT|CV)\.?\s+[A-Z][A-Za-z&.]*(?:\s+[A-Z][A-Za-z&.]*)*/;
const ROLE_LABEL = /^(?:posisi|position|jabatan)\s*:\s*(.+)$/i;

function work(lines: Line[]): JobEntry[] {
  const out: JobEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const r = l.text.match(RANGE);
    if (!r) continue;
    const start = parsePartialDate(r[1]);
    const end = parsePartialDate(r[2]);
    if (!start || !end) continue;

    let employer = none<string>();
    let role = none<string>();
    const sameEmp = l.text.match(EMPLOYER);
    if (sameEmp) {
      employer = got(sameEmp[0].trim(), l, sameEmp[0].trim());
      // "Role, PT X", "Role at PT X", "Role di PT X", "01/2020 - 02/2021: Role, PT X", "N. Role di PT X (...)"
      let before = l.text
        .slice(0, sameEmp.index)
        .replace(RANGE, "")
        .replace(/^[\s\d.:|-]+/, "");
      before = before.replace(/\s*(,|\bat\b|\bdi\b)\s*$/i, "").trim();
      if (before) role = got(before, l, before);
      else if (i > 0 && !RANGE.test(lines[i - 1].text) && !HEADINGS.test(lines[i - 1].text)) {
        // sidebar style: role on the line above "PT X | range"
        role = got(lines[i - 1].text, lines[i - 1], lines[i - 1].text, "medium");
      }
    } else {
      // classic style: range line, then employer line, then "Posisi: role"
      for (const next of lines.slice(i + 1, i + 4)) {
        if (RANGE.test(next.text)) break;
        const e = next.text.match(EMPLOYER);
        if (e && employer.value === null) employer = got(e[0].trim(), next, e[0].trim());
        const rl = next.text.match(ROLE_LABEL);
        if (rl && role.value === null) role = got(rl[1].trim(), next, rl[1].trim());
      }
    }
    out.push({ employer, role, startDate: got(start, l, r[1]), endDate: got(end, l, r[2]) });
  }
  return out;
}

const CERT_HEAD = /^(sertifikat.*|certific.*|pelatihan.*|certificates?)$/i;

function certifications(lines: Line[]): FieldOf<string>[] {
  const out: FieldOf<string>[] = [];
  const i = lines.findIndex((l) => CERT_HEAD.test(l.text));
  if (i < 0) return out;
  for (const l of lines.slice(i + 1)) {
    if (HEADINGS.test(l.text) || /^[A-Z ]{6,}$/.test(l.text)) break;
    if (/^(demikian|i declare)/i.test(l.text)) break;
    const t = l.text.replace(/^[-•*]\s*/, "").trim();
    if (t) out.push(got(t, l, t, "medium"));
  }
  return out;
}
