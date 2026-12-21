import { describe, expect, it } from "vitest";
import { EvidenceVerifier } from "../src/verify.js";
import { cv, f } from "./helpers.js";

const pages = [
  { page: 1, text: "Surat lamaran untuk PT Contoh di Jakarta" },
  { page: 2, text: "Nama Lengkap : Siti Rahayu\nAlamat : Jl. Melati No. 3, Bekasi\nNo. HP : 0810-1234-5678" },
];

describe("EvidenceVerifier", () => {
  const v = new EvidenceVerifier();

  it("keeps verified quotes, adds offsets and fixes a wrong page number", () => {
    const input = cv({ fullName: f("Siti Rahayu", "Nama Lengkap : Siti Rahayu", 1) });
    const { cv: out } = v.verify(input, pages);
    expect(out.fullName.evidence).toMatchObject({ page: 2, charStart: 0, charEnd: 26 });
    expect(out.fullName.confidence).toBe("high");
  });

  it("downgrades and warns when the quote is not in the source", () => {
    const input = cv({ city: f("Depok", "Alamat : Jl. Mawar, Depok", 2) });
    const { cv: out, warnings } = v.verify(input, pages);
    expect(out.city.confidence).toBe("low");
    expect(out.city.evidence?.charStart).toBeUndefined();
    expect(warnings.some((w) => w.code === "UNVERIFIED_EVIDENCE" && w.message.startsWith("city"))).toBe(true);
  });

  it("treats a value without evidence as unverified", () => {
    const input = cv({ phone: { value: "+6281012345678", evidence: null, confidence: "high" } });
    const { cv: out, warnings } = v.verify(input, pages);
    expect(out.phone.confidence).toBe("low");
    expect(warnings.map((w) => w.message)).toContain("phone has a value but no evidence quote");
  });

  it("does not mutate its input", () => {
    const input = cv({ city: f("Depok", "nowhere", 2) });
    v.verify(input, pages);
    expect(input.city.confidence).toBe("high");
  });
});
