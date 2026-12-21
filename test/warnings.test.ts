import { describe, expect, it } from "vitest";
import { ruleWarnings } from "../src/warnings.js";
import { cv, f, job } from "./helpers.js";

const now = new Date("2026-12-01T00:00:00Z");
const codes = (x: ReturnType<typeof ruleWarnings>) => x.map((w) => w.code);

describe("MISSING_REQUIRED", () => {
  it("is quiet for a complete CV", () => {
    expect(ruleWarnings(cv(), { now })).toEqual([]);
  });
  it("lists every missing required field in one warning", () => {
    const w = ruleWarnings(cv({ fullName: f(null), phone: f(null), education: [] }), { now });
    expect(codes(w)).toEqual(["MISSING_REQUIRED"]);
    expect(w[0].message).toBe("Missing required: name, phone, education");
  });
});

describe("TIMELINE_GAP", () => {
  it("fires for more than 12 months between jobs", () => {
    const w = ruleWarnings(cv({ workHistory: [job("PT A", "2018-01", "2019-01"), job("PT B", "2020-03", "2021-01")] }), { now });
    expect(codes(w)).toEqual(["TIMELINE_GAP"]);
    expect(w[0].message).toBe("13 months between PT A and PT B");
  });
  it("does not fire for exactly 12 months", () => {
    // Jan 2019 end, Feb 2020 start: Feb 2019..Jan 2020 = 12 empty months
    expect(
      ruleWarnings(cv({ workHistory: [job("PT A", "2018-01", "2019-01"), job("PT B", "2020-02", "present")] }), { now }),
    ).toEqual([]);
  });
  it("sorts jobs by start date first", () => {
    const w = ruleWarnings(cv({ workHistory: [job("PT B", "2022-01", "present"), job("PT A", "2018-01", "2019-06")] }), { now });
    expect(codes(w)).toEqual(["TIMELINE_GAP"]);
  });
  it("measures the gap from the latest end so far, not the previous job", () => {
    // A long job covers a short one; B starts right after A ends.
    const w = ruleWarnings(
      cv({
        workHistory: [job("PT A", "2015-01", "2020-12"), job("PT X", "2016-01", "2016-06"), job("PT B", "2021-01", "present")],
      }),
      { now },
    );
    expect(codes(w)).toEqual(["TIMELINE_OVERLAP"]);
  });
});

describe("TIMELINE_OVERLAP", () => {
  it("tolerates a one-month handover", () => {
    expect(
      ruleWarnings(cv({ workHistory: [job("PT A", "2018-01", "2019-03"), job("PT B", "2019-03", "present")] }), { now }),
    ).toEqual([]);
  });
  it("fires for a longer overlap", () => {
    const w = ruleWarnings(cv({ workHistory: [job("PT A", "2018-01", "2019-06"), job("PT B", "2019-01", "present")] }), { now });
    expect(codes(w)).toEqual(["TIMELINE_OVERLAP"]);
    expect(w[0].message).toBe("PT B overlaps PT A by 6 months");
  });
  it("treats an open-ended job as running until today", () => {
    const w = ruleWarnings(cv({ workHistory: [job("PT A", "2018-01", "present"), job("PT B", "2020-01", "2021-01")] }), { now });
    expect(codes(w)).toEqual(["TIMELINE_OVERLAP"]);
  });
});

describe("IMPLAUSIBLE_DATE", () => {
  it("flags senior high school starting before age 12", () => {
    const w = ruleWarnings(
      cv({
        dateOfBirth: f("2001-05-05"),
        education: [{ institution: f("SMA X"), level: f("SMA/SMK" as const), startYear: f(2010), endYear: f(2013) }],
      }),
      { now },
    );
    expect(codes(w)).toEqual(["IMPLAUSIBLE_DATE"]);
  });
  it("allows primary school at age 6", () => {
    const w = ruleWarnings(
      cv({
        dateOfBirth: f("2001-05-05"),
        education: [{ institution: f("SD X"), level: f("SD" as const), startYear: f(2007), endYear: f(2013) }],
      }),
      { now },
    );
    expect(w).toEqual([]);
  });
  it("flags work starting before age 12", () => {
    const w = ruleWarnings(
      cv({
        dateOfBirth: f("2005-01-01"),
        education: [{ institution: f("SD X"), level: f("SD" as const), startYear: f(2011), endYear: f(2017) }],
        workHistory: [job("PT A", "2015-01", "present")],
      }),
      { now },
    );
    expect(codes(w)).toEqual(["IMPLAUSIBLE_DATE"]);
  });
  it("flags work that ends in the future", () => {
    const w = ruleWarnings(cv({ workHistory: [job("PT A", "2024-01", "2027-06")] }), { now });
    expect(codes(w)).toEqual(["IMPLAUSIBLE_DATE"]);
    expect(w[0].message).toContain("ends in the future");
  });
  it("accepts 'present' and an end in the current month", () => {
    expect(ruleWarnings(cv({ workHistory: [job("PT A", "2024-01", "2026-12")] }), { now })).toEqual([]);
  });
  it("flags education that ends in the future or before it starts", () => {
    const w = ruleWarnings(
      cv({ education: [{ institution: f("SMK X"), level: f("SMA/SMK" as const), startYear: f(2016), endYear: f(2014) }] }),
      { now },
    );
    expect(w.map((x) => x.message)).toEqual(["SMK X ends before it starts"]);
  });
});
