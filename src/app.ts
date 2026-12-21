import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import { MAX_BYTES, UnsupportedFileError } from "./loader/index.js";
import { defaultDeps, type PipelineDeps, runPipeline } from "./pipeline.js";

export interface AppOptions {
  deps?: PipelineDeps;
  /** Requests allowed per IP per window. */
  rateLimit?: number;
  rateWindowMs?: number;
  publicDir?: string;
  datasetDir?: string;
}

/** Fixed-window, in-memory limiter. Good enough for one demo instance; use a shared store behind a load balancer. */
export function rateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (key: string, now = Date.now()): { ok: boolean; retryAfter: number } => {
    const entry = hits.get(key);
    if (!entry || now >= entry.reset) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return { ok: true, retryAfter: 0 };
    }
    entry.count++;
    return { ok: entry.count <= limit, retryAfter: Math.ceil((entry.reset - now) / 1000) };
  };
}

export function createApp(opts: AppOptions = {}) {
  const app = new Hono();
  let deps = opts.deps;
  const limit = rateLimiter(opts.rateLimit ?? 10, opts.rateWindowMs ?? 60 * 60 * 1000);
  const publicDir = opts.publicDir ?? join(process.cwd(), "public");

  app.get("/", (c) => c.html(readFileSync(join(publicDir, "index.html"), "utf8")));
  app.get("/health", (c) => c.json({ ok: true }));

  // Synthetic sample CVs for the demo (only files listed in the dataset manifest).
  const datasetDir = opts.datasetDir ?? join(process.cwd(), "dataset");
  const samples = (): { id: string; file: string; kind: string }[] => {
    try {
      return JSON.parse(readFileSync(join(datasetDir, "manifest.json"), "utf8")).files;
    } catch {
      return [];
    }
  };
  app.get("/samples", (c) => c.json(samples().map(({ id, file, kind }) => ({ id, file, kind }))));
  app.get("/samples/:file", (c) => {
    const name = c.req.param("file");
    if (!samples().some((s) => s.file === name)) return c.json({ error: "Unknown sample" }, 404);
    const type = name.endsWith(".pdf") ? "application/pdf" : "image/jpeg";
    return c.body(readFileSync(join(datasetDir, "files", name)), 200, { "Content-Type": type });
  });

  app.post("/extract", async (c) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0].trim() || c.req.header("x-real-ip") || "local";
    const rl = limit(ip);
    if (!rl.ok) {
      c.header("Retry-After", String(rl.retryAfter));
      return c.json({ error: "Rate limit reached: 10 extractions per hour. Try again later." }, 429);
    }
    const length = Number(c.req.header("content-length") ?? 0);
    if (length > MAX_BYTES + 64 * 1024) return c.json({ error: "File is larger than 10 MB" }, 413);

    let body: Record<string, unknown>;
    try {
      body = await c.req.parseBody();
    } catch {
      return c.json({ error: "Send the file as multipart/form-data in a field named 'file'" }, 400);
    }
    const file = body.file;
    if (!(file instanceof File)) return c.json({ error: "Send the file as multipart/form-data in a field named 'file'" }, 400);
    if (file.size > MAX_BYTES) return c.json({ error: "File is larger than 10 MB" }, 413);

    // Processed in memory only; nothing is written to disk or kept after the response.
    const bytes = new Uint8Array(await file.arrayBuffer());
    try {
      deps ??= defaultDeps();
      const result = await runPipeline(bytes, file.name || "upload", deps);
      return c.json(result);
    } catch (err) {
      if (err instanceof UnsupportedFileError) return c.json({ error: err.message }, 415);
      console.error("extract failed:", err instanceof Error ? err.message : err);
      return c.json({ error: "Extraction failed. Please try another file." }, 500);
    }
  });

  return app;
}
