import { describe, expect, it } from "vitest";
import { normalizePhone, normCity, normOrg, parseFullDate, parsePartialDate } from "../src/normalize.js";

describe("normalizePhone", () => {
  it.each([
    ["0810-1234-5678", "+6281012345678"],
    ["+62 810 1234 5678", "+6281012345678"],
    ["(+62) 810-1234-5678", "+6281012345678"],
    ["6281012345678", "+6281012345678"],
    ["12345", null],
  ])("%s -> %s", (raw, out) => expect(normalizePhone(raw)).toBe(out));
});

describe("dates", () => {
  it.each([
    ["14 Maret 1997", "1997-03-14"],
    ["14/03/1997", "1997-03-14"],
    ["14-03-1997", "1997-03-14"],
    ["March 14, 1997", "1997-03-14"],
    ["Bandung, 2 Agustus 2001", "2001-08-02"],
  ])("full %s", (raw, out) => expect(parseFullDate(raw)).toBe(out));

  it.each([
    ["Maret 2019", "2019-03"],
    ["Mar 2019", "2019-03"],
    ["03/2019", "2019-03"],
    ["Sekarang", "present"],
    ["Present", "present"],
    ["2019", "2019"],
  ])("partial %s", (raw, out) => expect(parsePartialDate(raw)).toBe(out));
});

describe("comparison normalisers", () => {
  it("ignores company suffixes and city prefixes", () => {
    expect(normOrg("PT. Sinar Abadi Tbk")).toBe(normOrg("Sinar Abadi"));
    expect(normCity("Kota Bekasi")).toBe("bekasi");
  });
});
