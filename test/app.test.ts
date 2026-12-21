import { describe, expect, it } from "vitest";
import { createApp, rateLimiter } from "../src/app.js";
import { HeuristicExtractor } from "../src/extractor/heuristic.js";
import type { PipelineDeps } from "../src/pipeline.js";
import { EvidenceVerifier } from "../src/verify.js";

const deps: PipelineDeps = {
  textSource: {
    load: async () => ({
      pages: [
        { page: 1, text: "Nama Lengkap : Siti Rahayu\nNo. HP : 0810-1234-5678\nPENDIDIKAN\n2013 - 2016 : SMK Cahaya Abadi" },
      ],
      origin: "pdf-text",
      mimeType: "application/pdf",
    }),
  },
  extractor: new HeuristicExtractor(),
  verifier: new EvidenceVerifier(),
};

const upload = (name = "cv.pdf") => {
  const form = new FormData();
  form.append("file", new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], name, { type: "application/pdf" }));
  return { method: "POST", body: form };
};

describe("POST /extract", () => {
  it("returns the CV, the page text and run metadata", async () => {
    const app = createApp({ deps });
    const res = await app.request("/extract", upload());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cv.fullName.value).toBe("Siti Rahayu");
    expect(body.cv.fullName.evidence.charStart).toBe(15);
    expect(body.pages[0].text).toContain("Siti Rahayu");
    expect(body.meta.extractor).toBe("heuristic");
  });

  it("rejects a request without a file", async () => {
    const res = await createApp({ deps }).request("/extract", { method: "POST", body: new FormData() });
    expect(res.status).toBe(400);
  });

  it("rate-limits per IP", async () => {
    const app = createApp({ deps, rateLimit: 2 });
    const send = () => app.request("/extract", { ...upload(), headers: { "x-forwarded-for": "203.0.113.7" } });
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    const third = await send();
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toBeTruthy();
  });
});

describe("rateLimiter", () => {
  it("resets after the window", () => {
    const limit = rateLimiter(1, 1000);
    expect(limit("a", 0).ok).toBe(true);
    expect(limit("a", 10).ok).toBe(false);
    expect(limit("a", 1001).ok).toBe(true);
    expect(limit("b", 10).ok).toBe(true);
  });
});
