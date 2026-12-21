/**
 * Generates the synthetic dataset: 30 CVs plus ground-truth labels, from a fixed seed.
 *   pnpm generate
 * Everything (names, phone numbers, schools, employers) is invented. No real candidate data.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Label, labelToCV } from "../src/labels.js";
import { ruleWarnings } from "../src/warnings.js";
import { type Lang, makeProfile, PLANT_CODES, type Plant, type Profile, REFERENCE_DATE, ymString } from "./gen/profile.js";
import { Rng } from "./gen/random.js";
import { degrade, imagePdf, newLayout, renderImage, renderPdf } from "./gen/render.js";
import { certText, coverLetter, pickStyle, renderTemplate, roleText, type TemplateId } from "./gen/templates.js";

export const SEED = 20261221;
const OUT = join(import.meta.dirname, "..", "dataset");

type Kind = Label["kind"];
interface Spec {
  kind: Kind;
  template: TemplateId;
  labels: Lang;
  content: Lang;
  plants?: Plant[];
  cover?: Lang;
  scan?: "jpg" | "pdf";
}

// 10 clean Indonesian, 8 English, 6 mixed / cover letter, 6 degraded scans; 8 files with planted issues.
const SPECS: Spec[] = [
  { kind: "clean-id", template: "classic", labels: "id", content: "id" },
  { kind: "clean-id", template: "narrative", labels: "id", content: "id" },
  { kind: "clean-id", template: "classic", labels: "id", content: "id", plants: ["gap"] },
  { kind: "clean-id", template: "sidebar", labels: "id", content: "id" },
  { kind: "clean-id", template: "simple", labels: "id", content: "id" },
  { kind: "clean-id", template: "narrative", labels: "id", content: "id", plants: ["implausible-education"] },
  { kind: "clean-id", template: "classic", labels: "id", content: "id" },
  { kind: "clean-id", template: "sidebar", labels: "id", content: "id" },
  { kind: "clean-id", template: "simple", labels: "id", content: "id", plants: ["missing-phone"] },
  { kind: "clean-id", template: "narrative", labels: "id", content: "id" },
  { kind: "en", template: "sidebar", labels: "en", content: "en" },
  { kind: "en", template: "simple", labels: "en", content: "en" },
  { kind: "en", template: "classic", labels: "en", content: "en", plants: ["overlap"] },
  { kind: "en", template: "narrative", labels: "en", content: "en" },
  { kind: "en", template: "sidebar", labels: "en", content: "en" },
  { kind: "en", template: "simple", labels: "en", content: "en", plants: ["future-end"] },
  { kind: "en", template: "classic", labels: "en", content: "en" },
  { kind: "en", template: "sidebar", labels: "en", content: "en" },
  { kind: "mixed", template: "classic", labels: "en", content: "id" },
  { kind: "mixed", template: "sidebar", labels: "id", content: "en", plants: ["overlap"] },
  { kind: "mixed", template: "narrative", labels: "en", content: "id" },
  { kind: "cover-letter", template: "classic", labels: "id", content: "id", cover: "id" },
  { kind: "cover-letter", template: "sidebar", labels: "id", content: "id", cover: "id", plants: ["missing-education"] },
  { kind: "cover-letter", template: "simple", labels: "id", content: "id", cover: "en" },
  { kind: "degraded", template: "classic", labels: "id", content: "id", scan: "jpg" },
  { kind: "degraded", template: "narrative", labels: "id", content: "id", scan: "jpg" },
  { kind: "degraded", template: "simple", labels: "en", content: "en", scan: "jpg", plants: ["gap"] },
  { kind: "degraded", template: "classic", labels: "id", content: "id", scan: "pdf" },
  { kind: "degraded", template: "sidebar", labels: "en", content: "en", scan: "pdf" },
  { kind: "degraded", template: "classic", labels: "id", content: "id", scan: "pdf" },
];

function docLanguage(spec: Spec): "id" | "en" | "mixed" {
  const langs = new Set<Lang>([spec.labels, spec.content, ...(spec.cover ? [spec.cover] : [])]);
  return langs.size > 1 ? "mixed" : [...langs][0];
}

function truthOf(p: Profile, spec: Spec, style: ReturnType<typeof pickStyle>): Label["truth"] {
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    fullName: p.fullName,
    dateOfBirth: `${p.dob.y}-${pad(p.dob.m)}-${pad(p.dob.d)}`,
    phone: p.phoneNational ? `+62${p.phoneNational}` : null,
    email: p.email,
    city: p.city,
    languageOfDocument: docLanguage(spec),
    education: p.education.map((e) => ({
      institution: e.institution,
      level: e.level,
      startYear: e.startYear,
      endYear: e.endYear,
    })),
    workHistory: p.jobs.map((j) => ({
      employer: j.employer,
      role: roleText(j, style),
      startDate: ymString(j.start),
      endDate: ymString(j.end),
    })),
    certifications: p.certKeys.map((k) => certText(k, style)),
  };
}

async function main() {
  rmSync(join(OUT, "files"), { recursive: true, force: true });
  rmSync(join(OUT, "labels"), { recursive: true, force: true });
  mkdirSync(join(OUT, "files"), { recursive: true });
  mkdirSync(join(OUT, "labels"), { recursive: true });
  const now = new Date(`${REFERENCE_DATE}T00:00:00Z`);
  const manifest: { id: string; file: string; kind: Kind; scanned: boolean; planted: string[] }[] = [];

  for (const [i, spec] of SPECS.entries()) {
    const id = `cv-${String(i + 1).padStart(2, "0")}`;
    const rng = new Rng(SEED + i * 7919);
    const plants = spec.plants ?? [];
    const expected = [...new Set(plants.map((p) => PLANT_CODES[p]))].sort();

    // Draw profiles until the warning rules, run on the ground truth, agree with what was planted:
    // planted issues must fire and clean files must not trip a rule by accident.
    let profile: Profile | null = null;
    let style = pickStyle(rng, spec.labels, spec.content);
    let truth: Label["truth"] | null = null;
    for (let attempt = 0; attempt < 200; attempt++) {
      const p = makeProfile(rng, plants);
      style = pickStyle(rng, spec.labels, spec.content);
      const t = truthOf(p, spec, style);
      const got = [...new Set(ruleWarnings(labelToCV(t), { now }).map((w) => w.code))].sort();
      if (JSON.stringify(got) === JSON.stringify(expected) && p.jobs.length > 0) {
        profile = p;
        truth = t;
        break;
      }
    }
    if (!profile || !truth) throw new Error(`${id}: could not draw a profile matching ${expected.join(",")}`);

    const layout = await newLayout();
    let page = 1;
    if (spec.cover) {
      coverLetter(profile, spec.cover, layout, rng);
      page = 2;
    }
    renderTemplate(spec.template, profile, style, layout, rng, page);

    let file: string;
    if (spec.scan) {
      if (layout.pageCount > 1) throw new Error(`${id}: degraded files must fit on one page`);
      const jpg = await degrade(renderImage(layout), rng);
      if (spec.scan === "jpg") {
        file = `${id}-${spec.kind}.jpg`;
        writeFileSync(join(OUT, "files", file), jpg);
      } else {
        file = `${id}-${spec.kind}.pdf`;
        writeFileSync(join(OUT, "files", file), await imagePdf(jpg, `Synthetic CV ${id}`));
      }
    } else {
      file = `${id}-${spec.kind}.pdf`;
      writeFileSync(join(OUT, "files", file), await renderPdf(layout, `Synthetic CV ${id}`));
    }

    const label: Label = {
      id,
      file,
      kind: spec.kind,
      scanned: Boolean(spec.scan),
      template: spec.template + (spec.cover ? `+cover-${spec.cover}` : ""),
      planted: plants,
      expectedWarnings: expected,
      truth,
    };
    writeFileSync(join(OUT, "labels", `${id}.json`), `${JSON.stringify(label, null, 2)}\n`);
    manifest.push({ id, file, kind: spec.kind, scanned: label.scanned, planted: plants });
    console.log(`${id}  ${spec.kind.padEnd(12)} ${label.template.padEnd(20)} ${plants.join(",")}`);
  }

  writeFileSync(
    join(OUT, "manifest.json"),
    `${JSON.stringify({ seed: SEED, referenceDate: REFERENCE_DATE, ciSubset: ["cv-03", "cv-11", "cv-20", "cv-22", "cv-25"], files: manifest }, null, 2)}\n`,
  );
  console.log(`Wrote ${manifest.length} files to dataset/`);
}

await main();
