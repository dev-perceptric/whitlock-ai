import "server-only";
import { HttpError, str } from "./http";
import { validDate } from "./ai";
import { MATTER_STATUSES, type MatterStatus } from "./matters";

export function dateField(value: unknown, field: string): string | null {
  const s = str(value, field, 20, false);
  if (!s) return null;
  const d = validDate(s);
  if (!d) throw new HttpError(400, `${field} must be a date like 2026-03-14.`);
  return d;
}

export function moneyField(value: unknown, field: string): number | null {
  const s = typeof value === "number" ? String(value) : str(value, field, 30, false);
  if (!s) return null;
  const n = Number(s.replace(/[$,\s]/g, ""));
  if (!Number.isFinite(n) || n < 0 || n > 1e12) throw new HttpError(400, `${field} must be a dollar amount, like 100000.`);
  return Math.round(n * 100) / 100;
}

export function statusField(value: unknown): MatterStatus {
  if (typeof value === "string" && (MATTER_STATUSES as readonly string[]).includes(value)) return value as MatterStatus;
  throw new HttpError(400, "Unknown matter status.");
}

/** The editable case fields. With partial = true, only fields present in the body are returned. */
export function matterFields(body: Record<string, unknown>, partial = false) {
  const out: Record<string, string | number | null> = {};
  const has = (k: string) => !partial || k in body;
  if (has("title")) out.title = str(body.title, "Case name", 200);
  if (has("client_name")) out.client_name = str(body.client_name, "Client name", 200);
  if (has("incident")) out.incident = str(body.incident, "What happened", 2000, false);
  if (has("incident_date")) out.incident_date = dateField(body.incident_date, "Date of loss");
  if (has("state")) out.state = str(body.state, "State", 60, false);
  if (has("insurer")) out.insurer = str(body.insurer, "Insurance company", 200, false);
  if (has("claim_number")) out.claim_number = str(body.claim_number, "Claim number", 100, false);
  if (has("policy_limit")) out.policy_limit = moneyField(body.policy_limit, "Policy limit");
  if (has("sol_date")) out.sol_date = dateField(body.sol_date, "Statute of limitations date");
  if (partial && "status" in body) out.status = statusField(body.status);
  return out;
}
