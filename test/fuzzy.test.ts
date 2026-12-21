import { describe, expect, it } from "vitest";
import { findQuote, similarity } from "../src/fuzzy.js";

const page = "Nama Lengkap : Siti Rahayu\nNo. HP / WA  : 0810-1234-5678\nEmail : siti@example.com";

describe("findQuote", () => {
  it("finds an exact quote and returns original offsets", () => {
    const m = findQuote("No. HP / WA : 0810-1234-5678", page)!;
    expect(m.score).toBe(1);
    expect(page.slice(m.start, m.end)).toBe("No. HP / WA  : 0810-1234-5678");
  });
  it("ignores case and whitespace differences", () => {
    const m = findQuote("nama lengkap :   SITI RAHAYU", page)!;
    expect(m.score).toBe(1);
  });
  it("tolerates small OCR errors", () => {
    const m = findQuote("Emall : siti@exarnple.com", page)!;
    expect(m.score).toBeGreaterThanOrEqual(0.85);
    expect(page.slice(m.start, m.end)).toContain("siti@example.com");
  });
  it("scores an invented quote low", () => {
    const m = findQuote("Tanggal Lahir : 14 Maret 1998", page);
    expect(m?.score ?? 0).toBeLessThan(0.6);
  });
  it("matches across a line break", () => {
    expect(findQuote("Siti Rahayu No. HP", page)!.score).toBe(1);
  });
});

describe("similarity", () => {
  it("is 1 for equal strings and lower for different ones", () => {
    expect(similarity("abc", "abc")).toBe(1);
    expect(similarity("kitten", "sitting")).toBeCloseTo(1 - 3 / 7);
  });
});
