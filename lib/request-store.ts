import "server-only";
import { notWalledSql } from "./access";
import { audit } from "./audit";
import { withOrg, type Db } from "./db";
import { reportError } from "./error-report";
import { listFacts } from "./facts";
import { recipients } from "./matter-deadlines";
import { notify } from "./notifications";
import { recordGaps, type RecordGaps } from "./record-gaps";
import { isLate, itemNow, statusNow, waiting, type RequestItem, type RequestStatus } from "./request-items";
import type { LetterFields } from "./request-letters";

// Records requests as they are saved, and how each one stands against what the file holds now.

export type RecordRequest = LetterFields & {
  id: string;
  matter_id: string;
  /** The letter in a person's own words, or as it was sent. null follows the details. */
  letter: string | null;
  second: string | null;
  status: RequestStatus;
  sent_on: string | null;
  due_on: string | null;
  /** Days until the answer is due. Negative when it is late. */
  days_left: number | null;
  second_sent_on: string | null;
  /** Why it was refused. */
  note: string;
  revision: number;
};
type Row = RecordRequest & { fresh: boolean };

const COLUMNS = `r.id, r.matter_id, r.kind, r.provider, r.address, r.patient, r.born_on::text AS born_on, r.care_from::text AS care_from, r.care_to::text AS care_to, r.reply_to, r.signer, r.items,
  r.letter, r.second_letter AS second, r.status, r.sent_on::text AS sent_on, r.due_on::text AS due_on, (r.due_on - current_date) AS days_left, r.second_sent_on::text AS second_sent_on, r.note, r.revision`;
/** True when the records Vault got a file, or a new version of one, after the request was written. */
const FRESH = `EXISTS (SELECT 1 FROM documents d JOIN injury_cases c ON c.vault_id = d.vault_id WHERE c.matter_id = r.matter_id AND GREATEST(d.created_at, d.version_at) > r.created_at) AS fresh`;

/** The page that opens on a case's requests. */
export const requestsPath = (matterId: string) => `/matters/${matterId}?tab=requests`;

type Gaps = Pick<RecordGaps, "missing" | "settled">;

/** A request with its items and status brought up to date. */
export function standing({ fresh, ...r }: Row, gaps: Gaps): RecordRequest {
  const keysOf = (status: string) => new Set(gaps.settled.filter((s) => s.status === status).flatMap((s) => s.keys));
  const file = { missing: gaps.missing, notNeeded: keysOf("not_needed"), covered: keysOf("covered"), fresh };
  const items = r.items.map((i) => itemNow(i, r.provider, r.items, file));
  return { ...r, items, status: statusNow(r.status, items) };
}

/** A case's requests as they stand now. Late ones come first, then drafts. */
export async function listRequests(db: Db, matterId: string, gaps: Gaps): Promise<RecordRequest[]> {
  const r = await db.query<Row>(
    `SELECT ${COLUMNS}, ${FRESH} FROM record_requests r WHERE r.matter_id = $1
      ORDER BY array_position(ARRAY['draft', 'sent', 'part', 'refused', 'received'], r.status), r.due_on, r.created_at, r.provider`,
    [matterId],
  );
  const all = r.rows.map((row) => standing(row, gaps));
  return [...all.filter(isLate), ...all.filter((x) => !isLate(x))];
}

/** One request as it was saved. "lock" holds it for the rest of the transaction. */
export async function findRequest(db: Db, id: string, lock = false): Promise<RecordRequest | null> {
  const r = await db.query<RecordRequest>(`SELECT ${COLUMNS} FROM record_requests r WHERE r.id = $1 ${lock ? "FOR UPDATE" : ""}`, [id]);
  return r.rows[0] ?? null;
}

export type ExportedRequest = RecordRequest & { matter: string };
/** Every request the firm has, or one matter's. */
export async function requestsToExport(db: Db, matterId: string | null): Promise<ExportedRequest[]> {
  const r = await db.query<ExportedRequest>(`SELECT ${COLUMNS}, m.name AS matter FROM record_requests r JOIN matters m ON m.id = r.matter_id WHERE $1::uuid IS NULL OR m.id = $1 ORDER BY m.name, r.created_at, r.id`, [matterId]);
  return r.rows;
}

/** What is missing from a case now, or null when the case has no records Vault. */
export async function gapsOf(db: Db, matterId: string): Promise<RecordGaps | null> {
  const c = (await db.query<{ vault_id: string | null; incident_date: string | null }>("SELECT vault_id, incident_date::text AS incident_date FROM injury_cases WHERE matter_id = $1", [matterId])).rows[0];
  if (!c?.vault_id) return null;
  return recordGaps(db, { matterId, vaultId: c.vault_id, incidentDate: c.incident_date }, await listFacts(db, c.vault_id));
}

export const saveItems = (db: Db, r: { id: string; items: RequestItem[]; status: RequestStatus }) =>
  db.query("UPDATE record_requests SET items = $2, status = $3, updated_at = now() WHERE id = $1", [r.id, JSON.stringify(r.items), r.status]);

/** Save how a case's requests stand now. With "tell", the team hears when everything a request asked for is in. */
export async function syncRequests(db: Db, orgId: string, matterId: string, tell: boolean): Promise<void> {
  const rows = (await db.query<Row>(`SELECT ${COLUMNS}, ${FRESH} FROM record_requests r WHERE r.matter_id = $1 ORDER BY r.created_at, r.id FOR UPDATE OF r`, [matterId])).rows;
  const gaps = rows.length ? await gapsOf(db, matterId) : null;
  if (!gaps) return;
  const pairs = rows.map((was) => ({ was, is: standing(was, gaps) }));
  const changed = pairs.filter(({ was, is }) => is.status !== was.status || is.items.some((item, i) => item.state !== was.items[i].state || item.left !== was.items[i].left));
  await changed.reduce(async (prev, { is }) => {
    await prev;
    await saveItems(db, is);
  }, Promise.resolve());
  const received = changed.filter(({ was, is }) => is.status === "received" && was.status !== "received");
  await Promise.all(received.map(({ is }) => audit(db, orgId, null, "request.received", is.provider, { matterId, requestId: is.id })));
  if (!tell || !received.length) return;
  const matter = (await db.query<{ name: string }>("SELECT name FROM matters WHERE id = $1", [matterId])).rows[0];
  const many = received.length > 1;
  await notify(
    db,
    orgId,
    await recipients(db, matterId),
    {
      kind: "records",
      title: `Records received: ${matter.name}`,
      body: `${many ? `${received.length} providers have` : "A provider has"} sent everything you asked for. Open the case to see what came in.`,
      link: requestsPath(matterId),
    },
    process.env.APP_URL ?? "",
  );
}

/** After a read: see which requests the new files answer. A problem here should not undo the read, so it is only reported. */
export async function syncAfterReading(orgId: string, runId: string): Promise<void> {
  try {
    await withOrg(orgId, async (db) => {
      const cases = await db.query<{ matter_id: string }>("SELECT c.matter_id FROM injury_cases c JOIN fact_runs f ON f.vault_id = c.vault_id WHERE f.id = $1", [runId]);
      await cases.rows.reduce(async (prev, c) => {
        await prev;
        await syncRequests(db, orgId, c.matter_id, true);
      }, Promise.resolve());
    });
  } catch (err) {
    await reportError(err, { job: "facts" });
  }
}

type From = Pick<LetterFields, "reply_to" | "signer">;
/** What the wizard starts with, so people type things once. */
export type RequestStart = Pick<LetterFields, "patient"> & {
  born_on: string;
  care_from: string;
  /** Who each kind of letter comes from. */
  from: Record<LetterFields["kind"], From>;
  addresses: { provider: string; address: string }[];
};

const PAST_MAX = 200;

export async function requestStart(db: Db, userId: string, matterId: string): Promise<RequestStart> {
  const m = await db.query<{ client: string; care_from: string | null; me: string | null }>(
    `SELECT m.client, c.incident_date::text AS care_from, (SELECT name FROM users WHERE id = $2) AS me
       FROM matters m JOIN injury_cases c ON c.matter_id = m.id WHERE m.id = $1`,
    [matterId, userId],
  );
  const { client, care_from, me } = m.rows[0];
  // This matter's letters, then this person's own from other matters they can still open.
  const past = await db.query<Pick<RecordRequest, "kind" | "patient" | "born_on" | "care_from" | "reply_to" | "signer" | "provider" | "address"> & { here: boolean }>(
    `SELECT r.kind, r.patient, r.born_on::text AS born_on, r.care_from::text AS care_from, r.reply_to, r.signer, r.provider, r.address, r.matter_id = $1 AS here
       FROM record_requests r WHERE r.matter_id = $1 OR (r.created_by = $2 AND ${notWalledSql("r.matter_id", "$2")})
      ORDER BY here DESC, r.created_at DESC LIMIT ${PAST_MAX}`,
    [matterId, userId],
  );
  const here = past.rows.filter((r) => r.here);
  const patient = here[0]?.patient ?? client;
  const own = here.find((r) => r.kind === "patient");
  const firm = past.rows.find((r) => r.kind === "firm");
  return {
    patient,
    born_on: here[0]?.born_on ?? "",
    care_from: here[0]?.care_from ?? care_from ?? "",
    from: { firm: { reply_to: firm?.reply_to ?? "", signer: firm?.signer || me || "" }, patient: { reply_to: own?.reply_to ?? "", signer: own?.signer ?? "" } },
    addresses: past.rows.filter((r) => r.address).map(({ provider, address }) => ({ provider, address })),
  };
}
