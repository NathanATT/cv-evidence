import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Label, labelToCV } from "../src/labels.js";
import { ruleWarnings } from "../src/warnings.js";

const dir = join(import.meta.dirname, "..", "dataset");
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
const labels = readdirSync(join(dir, "labels")).map((f) => Label.parse(JSON.parse(readFileSync(join(dir, "labels", f), "utf8"))));

describe("synthetic dataset", () => {
  it("has the planned mix of file kinds and at least 6 planted issues", () => {
    const count = (k: string) => labels.filter((l) => l.kind === k).length;
    expect(labels).toHaveLength(30);
    expect(count("clean-id")).toBe(10);
    expect(count("en")).toBe(8);
    expect(count("mixed") + count("cover-letter")).toBe(6);
    expect(count("degraded")).toBe(6);
    expect(labels.filter((l) => l.planted.length > 0).length).toBeGreaterThanOrEqual(6);
  });

  it("uses only reserved example domains and the unassigned 0810 prefix", () => {
    for (const l of labels) {
      if (l.truth.email) expect(l.truth.email).toMatch(/@example\.(com|net|org)$/);
      if (l.truth.phone) expect(l.truth.phone).toMatch(/^\+62810\d{8}$/);
    }
  });

  it.each(labels.map((l) => [l.id, l] as const))("%s: rules on the ground truth give exactly the planted warnings", (_, l) => {
    const now = new Date(`${manifest.referenceDate}T00:00:00Z`);
    const got = [...new Set(ruleWarnings(labelToCV(l.truth), { now }).map((w) => w.code))].sort();
    expect(got).toEqual(l.expectedWarnings);
  });
});
