import "server-only";
import { isUuid, type Db } from "./db";
import { audit } from "./audit";
import { requireMatter, requireVault } from "./access";
import { BAD_REQUEST, FORBIDDEN, HttpError, notFound, str } from "./errors";
import { latestRun, listFacts, unreadSize, type Fact } from "./facts";
import { findGaps, possibleDuplicates, specialsByProvider, specialsTotal, type Gap, type ProviderTotal } from "./injury-math";
import { requireOpenMatter } from "./matters";
import type { MissingItem } from "./missing-records";
import { dateField, moneyField } from "./money-field";
import { recordGaps, type Settled } from "./record-gaps";
import { listRequests, requestStart, type RecordRequest, type RequestStart } from "./request-store";
import { INJURY_STAGES, type InjuryStage } from "./injury-stages";

// Personal injury matters. A matter with a row in injury_cases is an injury matter. Its records
// sit in one Vault, so the Vault's sharing rules decide who can see and change the case.

export type InjuryCase = {
  matter_id: string;
  vault_id: string | null;
  stage: InjuryStage;
  incident: string;
  incident_date: string | null;
  state: string;
  insurer: string;
  claim_number: string;
  /** Dollars, as Postgres returns them: "100000.00". */
  policy_limit: string | null;
  /** The last day to file suit, typed by a person. */
  sol_date: string | null;
  /** True once suit is filed, which stops the alerts. */
  sol_done: boolean;
  /** Goes up when the details change, so a save from an older page is refused. */
  revision: number;
};
type CaseFields = Omit<InjuryCase, "matter_id" | "vault_id" | "sol_done" | "revision">;

const COLUMNS = `matter_id, vault_id, stage, incident, incident_date::text AS incident_date, state, insurer, claim_number, policy_limit, sol_date::text AS sol_date, sol_done_at IS NOT NULL AS sol_done, revision`;
const CONFLICT = 409;
const INCIDENT_MAX = 2000;
const STATE_MAX = 60;
const INSURER_MAX = 200;
const CLAIM_MAX = 100;
const VAULT_NAME_MAX = 120;

function stageField(value: unknown): InjuryStage {
  const stage = INJURY_STAGES.find((s) => s === value);
  if (!stage) throw new HttpError(BAD_REQUEST, "Pick a stage from the list.");
  return stage;
}

const FIELDS: { [K in keyof CaseFields]: (v: unknown) => CaseFields[K] } = {
  stage: stageField,
  incident: (v) => str(v, "What happened", INCIDENT_MAX, false),
  incident_date: (v) => dateField(v, "Date of loss"),
  state: (v) => str(v, "State", STATE_MAX, false),
  insurer: (v) => str(v, "Insurance company", INSURER_MAX, false),
  claim_number: (v) => str(v, "Claim number", CLAIM_MAX, false),
  policy_limit: (v) => moneyField(v, "Policy limit"),
  sol_date: (v) => dateField(v, "Limitations date"),
};

/** The case fields present in a request, checked. Fields that were not sent are left out. */
export function injuryInput(body: Record<string, unknown>): Partial<CaseFields> {
  const sent = Object.entries(FIELDS).filter(([k]) => k in body);
  return Object.fromEntries(sent.map(([k, check]) => [k, check(body[k])])) as Partial<CaseFields>;
}

export async function getInjuryCase(db: Db, matterId: string): Promise<InjuryCase | null> {
  if (!isUuid(matterId)) return null;
  const r = await db.query<InjuryCase>(`SELECT ${COLUMNS} FROM injury_cases WHERE matter_id = $1`, [matterId]);
  return r.rows[0] ?? null;
}

/** True for people on the matter's team and firm admins. */
async function onTeam(db: Db, userId: string, matterId: string): Promise<boolean> {
  const r = await db.query(
    `SELECT 1 FROM matters m WHERE m.id = $1 AND (
       EXISTS (SELECT 1 FROM matter_members mm WHERE mm.matter_id = m.id AND mm.user_id = $2)
       OR EXISTS (SELECT 1 FROM memberships ms WHERE ms.org_id = m.org_id AND ms.user_id = $2 AND ms.role IN ('owner', 'admin')))`,
    [matterId, userId],
  );
  return r.rows.length > 0;
}

/** The case, or a 404 when it is out of reach. "edit" also refuses closed matters. */
export async function requireInjuryCase(db: Db, userId: string, matterId: string, need: "see" | "edit"): Promise<InjuryCase> {
  await requireMatter(db, userId, matterId);
  const c = await getInjuryCase(db, matterId);
  if (!c) throw notFound("Injury case");
  if (c.vault_id) await requireVault(db, userId, c.vault_id, need);
  else if (!(await onTeam(db, userId, matterId))) throw notFound("Injury case");
  if (need === "edit") await requireOpenMatter(db, userId, matterId);
  return c;
}

/** Turn an open matter into an injury matter, with its own Vault for the records. */
export async function startInjuryCase(db: Db, orgId: string, userId: string, matterId: string): Promise<InjuryCase> {
  const m = await requireOpenMatter(db, userId, matterId);
  const name = `Records: ${m.name}`.slice(0, VAULT_NAME_MAX);
  const v = await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, $2, $3, 'matter', $4) RETURNING id", [orgId, name, userId, matterId]);
  const vaultId = v.rows[0].id;
  await audit(db, orgId, userId, "vault.created", name, { vaultId, visibility: "matter", matterId });
  await db.query("UPDATE matters SET client_side = 'plaintiff' WHERE id = $1 AND client_side = ''", [matterId]);
  await db.query("INSERT INTO injury_cases (org_id, matter_id, vault_id, created_by) VALUES ($1, $2, $3, $4)", [orgId, matterId, vaultId, userId]);
  await audit(db, orgId, userId, "injury.created", m.name, { matterId });
  return (await getInjuryCase(db, matterId)) as InjuryCase;
}

/** Point the case at its records Vault. Its files are read again, this time for visits and bills. */
async function setRecordsVault(db: Db, userId: string, matterId: string, vaultId: unknown): Promise<void> {
  const r = isUuid(vaultId) ? await db.query<{ matter_id: string | null }>("SELECT matter_id FROM vaults WHERE id = $1", [vaultId]) : null;
  if (!isUuid(vaultId) || r?.rows[0]?.matter_id !== matterId) throw new HttpError(BAD_REQUEST, "Pick one of this matter's Vaults for the records.");
  await requireVault(db, userId, vaultId, "edit");
  await db.query("UPDATE injury_cases SET vault_id = $2 WHERE matter_id = $1", [matterId, vaultId]);
  await db.query("DELETE FROM fact_files WHERE document_id IN (SELECT id FROM documents WHERE vault_id = $1)", [vaultId]);
}

/** Save the fields that were sent. "revision" is the one the person was looking at. On an open matter with no case yet, this adds one (new_vault also makes its Vault). */
export async function saveInjuryCase(db: Db, orgId: string, userId: string, matterId: string, body: Record<string, unknown>): Promise<InjuryCase> {
  const m = await requireMatter(db, userId, matterId);
  const current = await getInjuryCase(db, matterId);
  if (current) await requireInjuryCase(db, userId, matterId, "edit");
  else {
    await requireOpenMatter(db, userId, matterId);
    if (!(await onTeam(db, userId, matterId))) throw new HttpError(FORBIDDEN, "Only the matter's team or a firm admin can do this.");
    if (body.new_vault) return startInjuryCase(db, orgId, userId, matterId);
    await db.query("INSERT INTO injury_cases (org_id, matter_id, created_by) VALUES ($1, $2, $3)", [orgId, matterId, userId]);
    await audit(db, orgId, userId, "injury.created", m.name, { matterId });
  }
  if (current && "revision" in body) {
    const now = await db.query<{ revision: number }>("SELECT revision FROM injury_cases WHERE matter_id = $1 FOR UPDATE", [matterId]);
    if (now.rows[0]?.revision !== body.revision) throw new HttpError(CONFLICT, "Someone else changed this case after you opened it, so your changes weren't saved. Please refresh the page to see it as it is now, then make them again.");
  }
  if ("vault_id" in body && body.vault_id !== current?.vault_id) await setRecordsVault(db, userId, matterId, body.vault_id);
  const fields = Object.entries(injuryInput(body));
  if (fields.length) {
    // Column names come from FIELDS above, never from the request.
    const set = fields.map(([k], i) => `${k} = $${i + 2}`).join(", ");
    await db.query(`UPDATE injury_cases SET ${set}, revision = revision + 1 WHERE matter_id = $1`, [matterId, ...fields.map(([, v]) => v)]);
    if (current) await audit(db, orgId, userId, "injury.updated", m.name, { matterId, fields: fields.map(([k]) => k) });
  }
  if (typeof body.sol_done === "boolean" && body.sol_done !== current?.sol_done) {
    await db.query("UPDATE injury_cases SET sol_done_at = CASE WHEN $2 THEN now() END WHERE matter_id = $1", [matterId, body.sol_done]);
    await audit(db, orgId, userId, body.sol_done ? "injury.suit_filed" : "injury.suit_unfiled", m.name, { matterId });
  }
  return (await getInjuryCase(db, matterId)) as InjuryCase;
}

export type InjuryView = { injury: InjuryCase; canEdit: boolean; records: InjuryRecords | null; requestStart: RequestStart };

/** What the matter page shows. "exists" is true even when this person cannot open the records. */
export async function injuryView(db: Db, userId: string, matterId: string): Promise<{ exists: boolean; view: InjuryView | null }> {
  const injury = await getInjuryCase(db, matterId);
  if (!injury) return { exists: false, view: null };
  const can = async (need: "see" | "edit") => {
    try {
      await requireInjuryCase(db, userId, matterId, need);
      return true;
    } catch (err) {
      if (err instanceof HttpError) return false;
      throw err;
    }
  };
  if (!(await can("see"))) return { exists: true, view: null };
  return { exists: true, view: { injury, canEdit: await can("edit"), records: await injuryRecords(db, injury), requestStart: await requestStart(db, userId, matterId) } };
}

/** Facts shown on the matter page. The rest are one click away, in the records Vault. */
const CHRONOLOGY_ROWS = 100;

export type InjuryRecords = {
  vaultId: string;
  running: boolean;
  error: string;
  /** Files not read yet. */
  unread: number;
  count: number;
  /** Facts still marked "Check this". */
  toCheck: number;
  chronology: Fact[];
  total: number;
  specials: ProviderTotal[];
  duplicates: Fact[][];
  leftOut: Fact[];
  /** Bills in the total with no date, so nobody can tell if they came before the date of loss. */
  undated: number;
  gaps: Gap[];
  /** What the records point to and the file does not hold. */
  missing: MissingItem[];
  /** Missing items a person settled. */
  settled: Settled[];
  /** The Vault's files, to pick from when one covers a missing item. */
  files: { id: string; filename: string }[];
  /** Letters asking providers for missing records. */
  requests: RecordRequest[];
};

/** What the case's records add up to, or null when it has no records Vault. */
export async function injuryRecords(db: Db, injury: InjuryCase): Promise<InjuryRecords | null> {
  if (!injury.vault_id) return null;
  const facts = await listFacts(db, injury.vault_id);
  const run = await latestRun(db, injury.vault_id);
  const byId = new Map(facts.map((f) => [f.id, f]));
  const found = await recordGaps(db, { matterId: injury.matter_id, vaultId: injury.vault_id, incidentDate: injury.incident_date }, facts);
  return {
    vaultId: injury.vault_id,
    running: run?.status === "running",
    error: run?.status === "failed" ? (run.error ?? "") : "",
    unread: (await unreadSize(db, injury.vault_id)).files,
    count: facts.length,
    toCheck: facts.filter((f) => f.needs_review).length,
    chronology: facts.slice(0, CHRONOLOGY_ROWS),
    total: specialsTotal(facts),
    specials: specialsByProvider(facts),
    duplicates: possibleDuplicates(facts).map((group) => group.flatMap((id) => byId.get(id) ?? [])),
    leftOut: facts.filter((f) => f.kind === "bill" && !f.counted),
    undated: facts.filter((f) => f.kind === "bill" && f.counted && f.amount !== null && !f.happened_on).length,
    gaps: findGaps(facts, injury.incident_date),
    ...found,
    requests: await listRequests(db, injury.matter_id, found),
  };
}
