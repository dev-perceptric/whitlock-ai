import "server-only";
import { audit } from "./audit";
import { isUuid, type Db } from "./db";
import { BAD_REQUEST, HttpError, str } from "./errors";
import { listFacts } from "./facts";
import { requireInjuryCase } from "./injury";
import { missingLabel } from "./missing-records";
import { recordGaps } from "./record-gaps";
import { syncRequests } from "./request-store";

// What people decide about a missing record: a file covers it, or it is not needed.

const REASON_MAX = 300;
const KEYS_MAX = 2000;

function keysField(value: unknown): string[] {
  const keys = Array.isArray(value) ? value.filter((k): k is string => typeof k === "string") : [];
  if (!keys.length || keys.length > KEYS_MAX) throw new HttpError(BAD_REQUEST, "Pick a line from the list first.");
  return keys;
}

/** Settle one line of the list. The line must still be on it, so nobody answers something they did not see. */
export async function answerMissing(db: Db, orgId: string, userId: string, matterId: string, body: Record<string, unknown>): Promise<void> {
  const injury = await requireInjuryCase(db, userId, matterId, "edit");
  const keys = keysField(body.keys);
  const { status } = body;
  if (status !== "not_needed" && status !== "covered") throw new HttpError(BAD_REQUEST, "Pick what to do with this line.");
  const reason = str(body.reason ?? "", "Reason", REASON_MAX, status === "not_needed");
  if (!injury.vault_id) throw new HttpError(BAD_REQUEST, "Pick a Vault for this case's records first.");
  const { missing, files } = await recordGaps(db, { matterId, vaultId: injury.vault_id, incidentDate: injury.incident_date }, await listFacts(db, injury.vault_id));
  const item = missing.find((m) => keys.every((k) => m.keys.includes(k)));
  if (!item) throw new HttpError(BAD_REQUEST, "This line has changed since you opened it. Please refresh the page and try again.");
  const file = status === "covered" && isUuid(body.document_id) ? files.find((f) => f.id === body.document_id) : undefined;
  if (status === "covered" && !file) throw new HttpError(BAD_REQUEST, "Pick the file that covers it.");
  await db.query(
    `INSERT INTO record_answers (org_id, matter_id, key, label, status, reason, document_id, created_by)
     SELECT $1, $2, k, $4, $5, $6, $7, $8 FROM unnest($3::text[]) AS k
     ON CONFLICT (matter_id, key) DO UPDATE SET label = $4, status = $5, reason = $6, document_id = $7, created_by = $8, created_at = now()`,
    [orgId, matterId, [...new Set(keys)], missingLabel(item), status, reason, file?.id ?? null, userId],
  );
  await audit(db, orgId, userId, "records.settled", item.title, { matterId, status, reason, ...(file ? { file: file.filename } : {}) });
  await syncRequests(db, orgId, matterId, false);
}

/** Put a settled line back on the list. */
export async function undoAnswer(db: Db, orgId: string, userId: string, matterId: string, body: Record<string, unknown>): Promise<void> {
  await requireInjuryCase(db, userId, matterId, "edit");
  const r = await db.query<{ label: string }>("DELETE FROM record_answers WHERE matter_id = $1 AND key = ANY($2::text[]) RETURNING label", [matterId, keysField(body.keys)]);
  if (!r.rows.length) return;
  await audit(db, orgId, userId, "records.reopened", r.rows[0].label, { matterId });
  await syncRequests(db, orgId, matterId, false);
}
