// Vercel entry point: Vercel runs a Web-standard fetch handler exported from api/.
// Untested until the first deploy; see README "Deploying".
import { createApp } from "../src/app.js";

const app = createApp();

export const GET = (req: Request) => app.fetch(req);
export const POST = (req: Request) => app.fetch(req);
export default app;
