import { existsSync } from "node:fs";

/** Load .env from the working directory if it exists (Node's built-in loader; no dependency). */
export function loadEnv(path = ".env"): void {
  if (existsSync(path)) process.loadEnvFile(path);
}
