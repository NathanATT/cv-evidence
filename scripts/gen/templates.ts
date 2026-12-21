import { Flow, type Layout, PAGE_W } from "./layout.js";
import { CERTS, companyName, MONTHS_EN, MONTHS_ID, ROLES } from "./pools.js";
import type { JobTruth, Lang, Profile, SchoolTruth, Ym } from "./profile.js";
import type { Rng } from "./random.js";

export type TemplateId = "classic" | "sidebar" | "narrative" | "simple";

/** Per-document formatting choices, so the same facts appear in different shapes. */
export interface Style {
  labels: Lang; // language of headings and field labels
  content: Lang; // language of role names, month names, sentences
  monthFmt: "long" | "short" | "num";
  sep: string;
  dobFmt: "long" | "dmy-" | "dmy/" | "us";
  phoneFmt: number;
}

export function pickStyle(rng: Rng, labels: Lang, content: Lang): Style {
  const seps = content === "id" ? [" - ", " s/d ", " - "] : [" - ", " to ", " - "];
  const dobs: Style["dobFmt"][] = content === "id" ? ["long", "dmy-", "dmy/"] : ["long", "us", "dmy/"];
  return {
    labels,
    content,
    monthFmt: rng.pick(["long", "short", "num"] as const),
    sep: rng.pick(seps),
    dobFmt: rng.pick(dobs),
    phoneFmt: rng.int(0, 4),
  };
}

const SHORT_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const SHORT_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

export function fmtMonth(d: Ym | "present", s: Style): string {
  if (d === "present") return s.content === "id" ? "Sekarang" : "Present";
  if (s.monthFmt === "num") return `${pad(d.m)}/${d.y}`;
  const names = s.monthFmt === "long" ? (s.content === "id" ? MONTHS_ID : MONTHS_EN) : s.content === "id" ? SHORT_ID : SHORT_EN;
  return `${names[d.m - 1]} ${d.y}`;
}

export function fmtDob(p: Profile, s: Style): string {
  const { y, m, d } = p.dob;
  switch (s.dobFmt) {
    case "dmy-":
      return `${pad(d)}-${pad(m)}-${y}`;
    case "dmy/":
      return `${pad(d)}/${pad(m)}/${y}`;
    case "us":
      return `${MONTHS_EN[m - 1]} ${d}, ${y}`;
    default:
      return `${d} ${(s.content === "id" ? MONTHS_ID : MONTHS_EN)[m - 1]} ${y}`;
  }
}

export function fmtPhone(national: string, f: number): string {
  const a = national.slice(0, 3);
  const b = national.slice(3, 7);
  const c = national.slice(7);
  switch (f) {
    case 0:
      return `0${a}-${b}-${c}`;
    case 1:
      return `0${a} ${b} ${c}`;
    case 2:
      return `+62 ${a}-${b}-${c}`;
    case 3:
      return `0${national}`;
    default:
      return `(+62) ${a} ${b} ${c}`;
  }
}

export const roleText = (j: JobTruth, s: Style) => (s.content === "id" ? ROLES[j.roleKey].id : ROLES[j.roleKey].en);
export const certText = (k: number, s: Style) => (s.content === "id" ? CERTS[k].id : CERTS[k].en);
const period = (j: JobTruth, s: Style) => `${fmtMonth(j.start, s)}${s.sep}${fmtMonth(j.end, s)}`;

function levelDesc(e: SchoolTruth, lang: Lang): string {
  const smk = e.institution.startsWith("SMK");
  if (lang === "id")
    return {
      SD: "Sekolah Dasar",
      SMP: "Sekolah Menengah Pertama",
      "SMA/SMK": smk ? "Sekolah Menengah Kejuruan" : "Sekolah Menengah Atas",
      D3: "Diploma Tiga (D3)",
    }[e.level];
  return {
    SD: "Elementary School",
    SMP: "Junior High School",
    "SMA/SMK": smk ? "Vocational High School" : "Senior High School",
    D3: "Diploma (D3)",
  }[e.level];
}

const T = {
  id: {
    personal: "DATA PRIBADI",
    name: "Nama Lengkap",
    ttl: "Tempat, Tanggal Lahir",
    address: "Alamat",
    phone: "No. HP / WA",
    email: "Email",
    education: "PENDIDIKAN",
    work: "PENGALAMAN KERJA",
    certs: "SERTIFIKAT DAN PELATIHAN",
    position: "Posisi",
    contact: "KONTAK",
    dob: "TANGGAL LAHIR",
    profile: "PROFIL",
    skills: "KEAHLIAN",
    major: "Jurusan",
  },
  en: {
    personal: "PERSONAL DETAILS",
    name: "Full Name",
    ttl: "Place, Date of Birth",
    address: "Address",
    phone: "Phone",
    email: "Email",
    education: "EDUCATION",
    work: "WORK EXPERIENCE",
    certs: "CERTIFICATIONS",
    position: "Position",
    contact: "CONTACT",
    dob: "DATE OF BIRTH",
    profile: "PROFILE",
    skills: "SKILLS",
    major: "Major",
  },
};

const SKILLS = {
  id: ["Disiplin dan tepat waktu", "Mampu bekerja dalam tim", "Bersedia kerja shift", "Teliti dan jujur"],
  en: ["Disciplined and punctual", "Works well in a team", "Willing to work shifts", "Careful and honest"],
};

export function renderTemplate(id: TemplateId, p: Profile, s: Style, layout: Layout, rng: Rng, startPage = 1): void {
  switch (id) {
    case "classic":
      classic(p, s, layout, startPage);
      return;
    case "sidebar":
      sidebar(p, s, layout, rng, startPage);
      return;
    case "narrative":
      narrative(p, s, layout, startPage);
      return;
    case "simple":
      simple(p, s, layout, startPage);
      return;
  }
}

function classic(p: Profile, s: Style, layout: Layout, page: number) {
  const t = T[s.labels];
  const f = new Flow(layout, 60, PAGE_W - 120, 60, page);
  f.line("CURRICULUM VITAE", { size: 16, bold: true });
  f.heading(t.personal);
  f.kv(t.name, p.fullName);
  f.kv(t.ttl, `${p.birthPlace}, ${fmtDob(p, s)}`);
  f.kv(t.address, `${p.street}, ${p.city}`);
  if (p.phoneNational) f.kv(t.phone, fmtPhone(p.phoneNational, s.phoneFmt));
  f.kv(t.email, p.email);
  if (p.education.length) {
    f.heading(t.education);
    for (const e of p.education) {
      f.kv(`${e.startYear}${s.sep}${e.endYear}`, e.institution, 110);
      if (e.major) f.line(`${t.major}: ${e.major}`, { dx: 118, size: 9 });
    }
  }
  f.heading(t.work);
  for (const j of p.jobs) {
    f.line(period(j, s), { bold: true });
    f.line(j.employer, { dx: 10 });
    f.line(`${t.position}: ${roleText(j, s)}`, { dx: 10 });
    f.gap(3);
  }
  if (p.certKeys.length) {
    f.heading(t.certs);
    for (const k of p.certKeys) f.line(`- ${certText(k, s)}`);
  }
  f.heading(t.skills);
  f.line(SKILLS[s.content].slice(0, 3).join(", "));
}

function sidebar(p: Profile, s: Style, layout: Layout, rng: Rng, page: number) {
  const t = T[s.labels];
  const left = new Flow(layout, 40, 150, 70, page, true);
  left.heading(t.contact, 10);
  if (p.phoneNational) left.line(fmtPhone(p.phoneNational, s.phoneFmt), { size: 9 });
  left.line(p.email, { size: 8 });
  left.line(`${p.city}, Indonesia`, { size: 9 });
  left.heading(t.dob, 10);
  left.line(fmtDob(p, s), { size: 9 });
  if (p.certKeys.length) {
    left.heading(t.certs, 10);
    for (const k of p.certKeys) left.para(certText(k, s), { size: 8.5 });
  }
  left.heading(t.skills, 10);
  for (const sk of SKILLS[s.content].slice(0, 3)) left.para(sk, { size: 8.5 });

  const right = new Flow(layout, 215, PAGE_W - 255, 60, page, true);
  right.line(p.fullName.toUpperCase() === p.fullName ? p.fullName : p.fullName, { size: 20, bold: true });
  const latest = p.jobs[p.jobs.length - 1];
  if (latest) right.line(roleText(latest, s), { size: 11 });
  right.heading(t.profile, 10);
  right.para(
    s.content === "id"
      ? `Pekerja yang ${rng.pick(["rajin", "jujur", "disiplin"])} dengan pengalaman di bidang operasional. Siap bekerja dengan target dan sistem shift.`
      : `${rng.pick(["Hard-working", "Reliable", "Disciplined"])} worker with hands-on operations experience. Comfortable with targets and shift work.`,
    { size: 9 },
  );
  right.heading(t.work, 10);
  for (const j of [...p.jobs].reverse()) {
    right.line(roleText(j, s), { bold: true, size: 9.5 });
    right.line(`${j.employer} | ${period(j, s)}`, { size: 9 });
    right.gap(3);
  }
  if (p.education.length) {
    right.heading(t.education, 10);
    for (const e of p.education) {
      right.line(e.institution, { bold: true, size: 9.5 });
      right.line(`${levelDesc(e, s.content)}, ${e.startYear}${s.sep}${e.endYear}`, { size: 9 });
    }
  }
}

function narrative(p: Profile, s: Style, layout: Layout, page: number) {
  const id = s.content === "id";
  const f = new Flow(layout, 60, PAGE_W - 120, 60, page);
  f.line(s.labels === "id" ? "DAFTAR RIWAYAT HIDUP" : "CURRICULUM VITAE", { size: 15, bold: true });
  f.gap(6);
  const phone = p.phoneNational ? fmtPhone(p.phoneNational, s.phoneFmt) : null;
  const intro = id
    ? `Nama saya ${p.fullName}, lahir di ${p.birthPlace} pada tanggal ${fmtDob(p, s)}. Saat ini saya berdomisili di ${p.street}, ${p.city}. Saya dapat dihubungi melalui ${phone ? `nomor ${phone} atau ` : ""}email ${p.email}.`
    : `My name is ${p.fullName}, born in ${p.birthPlace} on ${fmtDob(p, s)}. I currently live at ${p.street}, ${p.city}. You can reach me ${phone ? `on ${phone} or ` : ""}by email at ${p.email}.`;
  f.para(intro);
  if (p.education.length) {
    f.heading(s.labels === "id" ? "Riwayat Pendidikan" : "Education");
    p.education.forEach((e, i) => {
      f.line(`${i + 1}. ${e.institution} (${e.startYear}${s.sep}${e.endYear})`);
    });
  }
  f.heading(s.labels === "id" ? "Riwayat Pekerjaan" : "Work History");
  p.jobs.forEach((j, i) => {
    f.para(`${i + 1}. ${roleText(j, s)} ${id ? "di" : "at"} ${j.employer} (${period(j, s)})`);
  });
  if (p.certKeys.length) {
    f.heading(s.labels === "id" ? "Sertifikat" : "Certificates");
    for (const k of p.certKeys) f.line(`- ${certText(k, s)}`);
  }
  f.gap(10);
  f.para(
    id
      ? "Demikian daftar riwayat hidup ini saya buat dengan sebenar-benarnya."
      : "I declare that the information above is true and correct.",
  );
  f.gap(8);
  f.line(`${p.city}, ${id ? "2 November 2026" : "2 November 2026"}`);
  f.gap(18);
  f.line(p.fullName);
}

function simple(p: Profile, s: Style, layout: Layout, page: number) {
  const en = s.labels === "en";
  const f = new Flow(layout, 60, PAGE_W - 120, 60, page);
  f.line(en ? "RESUME" : "RIWAYAT HIDUP", { size: 16, bold: true });
  f.gap(4);
  f.line(`${en ? "Name" : "Nama"}: ${p.fullName}`);
  f.line(`${en ? "Date of Birth" : "Tanggal Lahir"}: ${fmtDob(p, s)}`);
  f.line(`${en ? "Address" : "Alamat"}: ${p.street}, ${p.city}`);
  if (p.phoneNational) f.line(`${en ? "Mobile" : "HP"}: ${fmtPhone(p.phoneNational, s.phoneFmt)}`);
  f.line(`Email: ${p.email}`);
  f.heading(en ? "Work Experience" : "Pengalaman Kerja");
  for (const j of [...p.jobs].reverse()) f.para(`${period(j, s)}: ${roleText(j, s)}, ${j.employer}`);
  if (p.education.length) {
    f.heading(en ? "Education" : "Pendidikan");
    for (const e of p.education) f.para(`${e.startYear}${s.sep}${e.endYear}: ${e.institution}${e.major ? `, ${e.major}` : ""}`);
  }
  if (p.certKeys.length) {
    f.heading(en ? "Certificates" : "Sertifikat");
    for (const k of p.certKeys) f.line(`- ${certText(k, s)}`);
  }
}

/** Cover letter page placed before the CV. Mentions a different company and city as distractors. */
export function coverLetter(p: Profile, lang: Lang, layout: Layout, rng: Rng): void {
  const f = new Flow(layout, 70, PAGE_W - 140, 70, 1);
  const target = companyName(rng.pick.bind(rng));
  const targetCity = rng.pick(["Jakarta Selatan", "Jakarta Pusat", "Cikarang", "Tangerang Selatan"]);
  const job = p.jobs[p.jobs.length - 1];
  const role = job ? ROLES[job.roleKey][lang] : lang === "id" ? "Staf Operasional" : "Operations Staff";
  if (lang === "id") {
    f.line(`${p.city}, 2 November 2026`);
    f.gap(10);
    f.line("Perihal: Lamaran Pekerjaan");
    f.gap(10);
    f.line("Kepada Yth.");
    f.line(`Bapak/Ibu HRD ${target}`);
    f.line(`di ${targetCity}`);
    f.gap(12);
    f.line("Dengan hormat,");
    f.para(
      `Berdasarkan informasi lowongan yang saya dapatkan, saya bermaksud mengajukan lamaran untuk posisi ${role} di ${target}. Saya terbiasa bekerja dengan sistem shift dan siap ditempatkan di area ${targetCity} dan sekitarnya.`,
    );
    f.para(
      "Sebagai bahan pertimbangan, bersama surat ini saya lampirkan daftar riwayat hidup. Besar harapan saya untuk dapat mengikuti proses seleksi selanjutnya.",
    );
    f.gap(8);
    f.line("Hormat saya,");
  } else {
    f.line(`${p.city}, 2 November 2026`);
    f.gap(10);
    f.line(`To the HR Manager, ${target}`);
    f.line(targetCity);
    f.gap(12);
    f.line("Dear Sir or Madam,");
    f.para(
      `I am writing to apply for the ${role} position at ${target}. I am used to shift work and happy to be placed anywhere in the ${targetCity} area.`,
    );
    f.para(
      "Please find my CV attached for your consideration. I would welcome the chance to join the next stage of your selection process.",
    );
    f.gap(8);
    f.line("Yours faithfully,");
  }
  f.gap(24);
  f.line(p.fullName);
}
