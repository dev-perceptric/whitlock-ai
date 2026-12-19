import { healthCheck } from "@/lib/health";

const OK = 200;
const UNAVAILABLE = 503;

/** For the uptime monitor: checks the database, file storage and job queue. No sign-in, and no details that help an attacker. */
export async function GET(): Promise<Response> {
  const h = await healthCheck();
  return Response.json(h, { status: h.ok ? OK : UNAVAILABLE, headers: { "Cache-Control": "no-store" } });
}
