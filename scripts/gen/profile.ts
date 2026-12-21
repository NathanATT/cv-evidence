import { CERTS, CITIES, companyName, FIRST_NAMES, LAST_NAMES, ROLES, STREETS, schoolName } from "./pools.js";
import type { Rng } from "./random.js";

export type Lang = "id" | "en";
export type Level = "SD" | "SMP" | "SMA/SMK" | "D3";
export type Plant = "gap" | "overlap" | "implausible-education" | "future-end" | "missing-phone" | "missing-education";

/** Reference "today" for the dataset; the eval passes it to the rules so results never drift. */
export const REFERENCE_DATE = "2026-12-01";
const REF_Y = 2026;
const REF_M = 12;

export interface Ym {
  y: number;
  m: number; // 1..12
}

export interface SchoolTruth {
  institution: string;
  level: Level;
  startYear: number;
  endYear: number;
  major?: string;
}

export interface JobTruth {
  employer: string;
  roleKey: number; // index into ROLES
  start: Ym;
  end: Ym | "present";
}

export interface Profile {
  fullName: string;
  firstName: string;
  lastName: string;
  dob: { y: number; m: number; d: number };
  birthPlace: string;
  city: string;
  street: string;
  phoneNational: string | null; // e.g. "81012345678" (no leading 0)
  email: string;
  education: SchoolTruth[];
  jobs: JobTruth[];
  certKeys: number[];
  plants: Plant[];
}

const toIdx = (d: Ym) => d.y * 12 + (d.m - 1);
const fromIdx = (i: number): Ym => ({ y: Math.floor(i / 12), m: (i % 12) + 1 });
const REF_IDX = toIdx({ y: REF_Y, m: REF_M });

export function makeProfile(rng: Rng, plants: Plant[]): Profile {
  const words = rng.int(1, 10) <= 2 ? 3 : 2;
  const firstName = rng.pick(FIRST_NAMES);
  const lastName = rng.pick(LAST_NAMES);
  const middle = words === 3 ? `${rng.pick(LAST_NAMES)} ` : "";
  const fullName = `${firstName} ${middle}${lastName}`;
  const dob = { y: rng.int(1990, 2003), m: rng.int(1, 12), d: rng.int(1, 28) };
  const city = rng.pick(CITIES);
  const birthPlace = rng.chance(0.4) ? city : rng.pick(CITIES);
  const street = `Jl. ${rng.pick(STREETS)} No. ${rng.int(1, 120)}, RT 0${rng.int(1, 9)}/RW 0${rng.int(1, 9)}`;
  // 0810 is used for every number: a mobile prefix not assigned to any Indonesian operator.
  const phoneNational = plants.includes("missing-phone") ? null : `810${rng.digits(8)}`;
  const email =
    `${firstName}.${lastName}${rng.int(10, 99)}@${rng.pick(["example.com", "example.net", "example.org"])}`.toLowerCase();

  // Education: SD (6y), SMP (3y), SMA/SMK (3y), optionally D3.
  const sdStart = dob.y + rng.int(6, 7);
  const sd: SchoolTruth = {
    institution: schoolName("SD", rng.pick.bind(rng)),
    level: "SD",
    startYear: sdStart,
    endYear: sdStart + 6,
  };
  const smp: SchoolTruth = {
    institution: schoolName("SMP", rng.pick.bind(rng)),
    level: "SMP",
    startYear: sd.endYear,
    endYear: sd.endYear + 3,
  };
  const smk = rng.chance(0.55);
  const sma: SchoolTruth = {
    institution: schoolName(smk ? "SMK" : "SMA", rng.pick.bind(rng)),
    level: "SMA/SMK",
    startYear: smp.endYear,
    endYear: smp.endYear + 3,
    major: smk
      ? rng.pick(["Teknik Mesin", "Tata Boga", "Akuntansi", "Teknik Kendaraan Ringan", "Perhotelan"])
      : rng.pick(["IPA", "IPS"]),
  };
  let education: SchoolTruth[] = rng.chance(0.5) ? [sma, smp, sd] : rng.chance(0.6) ? [sma, smp] : [sma];
  let workStartYear = sma.endYear;
  if (rng.chance(0.15)) {
    const d3: SchoolTruth = {
      institution: schoolName("Politeknik", rng.pick.bind(rng)),
      level: "D3",
      startYear: sma.endYear,
      endYear: sma.endYear + 3,
      major: "Manajemen Logistik",
    };
    education = [d3, ...education];
    workStartYear = d3.endYear;
  }
  if (plants.includes("implausible-education")) {
    // Planted: senior high school that "starts" at age 9.
    const fake = { ...sma, startYear: dob.y + 9, endYear: dob.y + 12 };
    education = [fake];
  }
  if (plants.includes("missing-education")) education = [];

  // Work history: contiguous jobs (1–4 months between them) unless a timeline issue is planted.
  const needsTwo = plants.includes("gap") || plants.includes("overlap");
  const nJobs = needsTwo ? rng.int(2, 4) : rng.int(1, 4);
  const jobs: JobTruth[] = [];
  let cursor = toIdx({ y: workStartYear, m: rng.int(6, 12) });
  const usedEmployers = new Set<string>();
  for (let k = 0; k < nJobs; k++) {
    let start = cursor;
    if (k === 1 && plants.includes("gap")) start = toIdx(fromIdx(cursor)) + rng.int(14, 26); // > 12 months
    if (k === 1 && plants.includes("overlap")) {
      const prev = jobs[0];
      const prevEnd = toIdx(prev.end as Ym);
      start = prevEnd - rng.int(4, 8); // overlaps by 5–9 months
    }
    if (start >= REF_IDX - 3) break;
    const duration = rng.int(8, 36);
    const end = start + duration;
    let employer = companyName(rng.pick.bind(rng));
    while (usedEmployers.has(employer)) employer = companyName(rng.pick.bind(rng));
    usedEmployers.add(employer);
    const last = k === nJobs - 1;
    const roleKey = rng.int(0, ROLES.length - 1);
    if (end >= REF_IDX || (last && rng.chance(0.5))) {
      jobs.push({ employer, roleKey, start: fromIdx(start), end: "present" });
      break;
    }
    jobs.push({ employer, roleKey, start: fromIdx(start), end: fromIdx(end) });
    cursor = end + rng.int(1, 4);
    if (k === 0 && plants.includes("overlap")) cursor = end; // handled above
  }
  if (plants.includes("future-end")) {
    const lastJob = jobs[jobs.length - 1];
    lastJob.end = fromIdx(REF_IDX + rng.int(4, 14)); // ends after the reference date
  }

  const certKeys = rng.sample(
    CERTS.map((_, i) => i),
    rng.int(0, 3),
  );

  return {
    fullName,
    firstName,
    lastName,
    dob,
    birthPlace,
    city,
    street,
    phoneNational,
    email,
    education,
    jobs,
    certKeys,
    plants,
  };
}

export const ymString = (d: Ym | "present") => (d === "present" ? "present" : `${d.y}-${String(d.m).padStart(2, "0")}`);

export const PLANT_CODES: Record<Plant, string> = {
  gap: "TIMELINE_GAP",
  overlap: "TIMELINE_OVERLAP",
  "implausible-education": "IMPLAUSIBLE_DATE",
  "future-end": "IMPLAUSIBLE_DATE",
  "missing-phone": "MISSING_REQUIRED",
  "missing-education": "MISSING_REQUIRED",
};
