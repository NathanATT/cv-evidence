import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadEnv } from "./env.js";

loadEnv();
const port = Number(process.env.PORT ?? 3000);
const app = createApp();
serve({ fetch: app.fetch, port }, (info) => {
  console.log(`cv-evidence listening on http://localhost:${info.port}`);
});
