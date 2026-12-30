import { handle } from "@server/vercel";

/* Vercel only: every /api request goes to the Fastify app (src/server/vercel.ts). Locally, server.ts answers /api itself. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** The Excel report is the slowest answer; it needs more than the default. */
export const maxDuration = 60;

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
