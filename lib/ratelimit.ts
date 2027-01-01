import "server-only";
import { query } from "./db";
import { HttpError } from "./errors";

// Slow down guessing: after too many failures for a key in the window, refuse until the window passes.

const MAX_FAILS = 5;
/** Offices share one IP address, so the IP limit is higher than the per-email one. */
const MAX_IP_FAILS = 50;
const limitFor = (key: string) => (key.includes("ip:") ? MAX_IP_FAILS : MAX_FAILS);
const WINDOW_MINUTES = 15;
const TOO_MANY = 429;

/** The caller's IP address. Traefik sets X-Real-Ip and drops any the browser sent. */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip");
  if (real) return real.trim();
  const forwarded = (headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return forwarded[forwarded.length - 1] ?? "";
}

const tooMany = () => new HttpError(TOO_MANY, `Too many tries. Wait ${WINDOW_MINUTES} minutes and try again.`);

/** Throw 429 when any key has too many recent failures. */
export async function checkLimit(keys: string[]): Promise<void> {
  const used = keys.filter(Boolean);
  if (!used.length) return;
  const rows = await query<{ key: string; n: number }>(
    `SELECT key, count(*)::int AS n FROM login_attempts
      WHERE key = ANY($1) AND created_at > now() - ($2 || ' minutes')::interval GROUP BY key`,
    [used, String(WINDOW_MINUTES)],
  );
  if (rows.some((r) => r.n >= limitFor(r.key))) {
    throw tooMany();
  }
}

export async function recordFailure(keys: string[]): Promise<void> {
  const used = keys.filter(Boolean);
  if (!used.length) return;
  await query("INSERT INTO login_attempts (key) SELECT unnest($1::text[])", [used]);
  await query("DELETE FROM login_attempts WHERE created_at < now() - interval '1 day'");
}

/** Count a try before it is checked, so many at the same moment can't all get through. Clear the key when the try is right. */
export async function takeTry(key: string): Promise<void> {
  await checkLimit([key]);
  await recordFailure([key]);
  const rows = await query<{ n: number }>("SELECT count(*)::int AS n FROM login_attempts WHERE key = $1 AND created_at > now() - ($2 || ' minutes')::interval", [key, String(WINDOW_MINUTES)]);
  if (rows[0].n > limitFor(key)) throw tooMany();
}

export async function clearFailures(keys: string[]): Promise<void> {
  await query("DELETE FROM login_attempts WHERE key = ANY($1)", [keys.filter(Boolean)]);
}

/** The keys for a sign-in try: one for the email and one for the IP address. */
export function signInKeys(email: string, ip: string): string[] {
  return [email ? `email:${email}` : "", ip ? `ip:${ip}` : ""];
}
