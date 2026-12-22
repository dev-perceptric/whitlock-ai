import "server-only";
import { groundRules } from "./ai";
import { withOrg, type Db } from "./db";
import { BAD_REQUEST, HttpError } from "./errors";
import { currentOrg, currentScope, currentUser, type Scope } from "./usage";

// How the firm works and how each lawyer likes things done, added to AI prompts in a short block.
// The firm profile is shared. Memory notes belong to one person and are never shown to anyone else.

export type FirmProfile = {
  practice_areas: string;
  jurisdictions: string;
  usual_side: string;
  industries: string;
  house_style: string;
  memory_on: boolean;
};

export type Memory = { id: string; text: string; source: "user" | "ai"; created_at: Date };

const FIELD_MAX = 500;
const SIDE_MAX = 100;
export const MEMORY_MAX_CHARS = 300;
export const MAX_MEMORIES = 50;
/** Notes sent with each prompt, newest first. */
const NOTES_IN_PROMPT = 30;

export const SIDE_SUGGESTIONS = [
  "buyer",
  "seller",
  "landlord",
  "tenant",
  "employer",
  "employee",
  "licensor",
  "licensee",
  "discloser",
  "recipient",
  "lender",
  "borrower",
  "customer",
  "supplier",
  "plaintiff",
  "defendant",
];

const EMPTY: FirmProfile = { practice_areas: "", jurisdictions: "", usual_side: "", industries: "", house_style: "", memory_on: true };

export async function getProfile(db: Db): Promise<FirmProfile> {
  const r = await db.query<FirmProfile>("SELECT practice_areas, jurisdictions, usual_side, industries, house_style, memory_on FROM firm_profiles LIMIT 1");
  return r.rows[0] ?? EMPTY;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function profileInput(body: Record<string, unknown>): FirmProfile {
  return {
    practice_areas: text(body.practice_areas, FIELD_MAX),
    jurisdictions: text(body.jurisdictions, FIELD_MAX),
    usual_side: text(body.usual_side, SIDE_MAX),
    industries: text(body.industries, FIELD_MAX),
    house_style: text(body.house_style, FIELD_MAX),
    memory_on: body.memory_on !== false,
  };
}

export async function saveProfile(db: Db, orgId: string, userId: string, p: FirmProfile): Promise<void> {
  await db.query(
    `INSERT INTO firm_profiles (org_id, practice_areas, jurisdictions, usual_side, industries, house_style, memory_on, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
     ON CONFLICT (org_id) DO UPDATE SET practice_areas = $2, jurisdictions = $3, usual_side = $4, industries = $5, house_style = $6,
       memory_on = $7, updated_by = $8, updated_at = now()`,
    [orgId, p.practice_areas, p.jurisdictions, p.usual_side, p.industries, p.house_style, p.memory_on, userId],
  );
}

export const sideInput = (v: unknown) => text(v, SIDE_MAX);

// ---------------------------------------------------------------------------
// Memory
// ---------------------------------------------------------------------------

export async function listMemories(db: Db, userId: string): Promise<Memory[]> {
  const r = await db.query<Memory>("SELECT id, text, source, created_at FROM memories WHERE user_id = $1 ORDER BY created_at DESC", [userId]);
  return r.rows;
}

/** Whether a person's memory is on: the firm allows it and the person has not turned it off. */
export async function memoryOn(db: Db, userId: string): Promise<{ firm: boolean; mine: boolean }> {
  const firm = (await getProfile(db)).memory_on;
  const mine = (await db.query<{ on_: boolean }>("SELECT on_ FROM memory_settings WHERE user_id = $1", [userId])).rows[0]?.on_ ?? true;
  return { firm, mine };
}

export async function setMyMemory(db: Db, orgId: string, userId: string, on: boolean): Promise<void> {
  await db.query(
    "INSERT INTO memory_settings (org_id, user_id, on_) VALUES ($1, $2, $3) ON CONFLICT (org_id, user_id) DO UPDATE SET on_ = $3",
    [orgId, userId, on],
  );
}

/** Save a note. The same note twice is kept once. */
export async function addMemory(db: Db, orgId: string, userId: string, note: string, source: "user" | "ai"): Promise<Memory | null> {
  const clean = note.trim().split("\n").join(" ").slice(0, MEMORY_MAX_CHARS);
  if (!clean) throw new HttpError(BAD_REQUEST, "Write the note to remember.");
  const on = await memoryOn(db, userId);
  if (!on.firm || !on.mine) return null;
  const same = await db.query<Memory>("SELECT id, text, source, created_at FROM memories WHERE user_id = $1 AND lower(text) = lower($2)", [userId, clean]);
  if (same.rows[0]) return same.rows[0];
  const count = (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM memories WHERE user_id = $1", [userId])).rows[0].n;
  if (count >= MAX_MEMORIES) throw new HttpError(BAD_REQUEST, `You can keep up to ${MAX_MEMORIES} notes. Delete one first.`);
  const r = await db.query<Memory>(
    "INSERT INTO memories (org_id, user_id, text, source) VALUES ($1, $2, $3, $4) RETURNING id, text, source, created_at",
    [orgId, userId, clean, source],
  );
  return r.rows[0];
}

// Accepts: a message that starts with "remember", as in "Remember that I prefer bullet summaries" or "remember: cite sections".
// Rejects: "Do you remember the lease?", where "remember" is not the first word.
// https://regex101.com/?regex=%5E%5Cs*remember(%3F%3A%5Cs%2Bthat)%3F%5Cs*%5B%3A%2C-%5D%3F%5Cs%2B(.%2B)%24&flags=is&testString=Remember%20that%20I%20prefer%20bullet%20summaries
const REMEMBER = /^\s*remember(?:\s+that)?\s*[:,-]?\s+(.+)$/is;

/** The note in a "remember ..." message, or null. */
export function rememberCommand(message: string): string | null {
  const m = REMEMBER.exec(message);
  return m ? m[1].trim().slice(0, MEMORY_MAX_CHARS) : null;
}

// ---------------------------------------------------------------------------
// The block added to AI prompts
// ---------------------------------------------------------------------------

/** The party the firm acts for, from the matter the work belongs to. */
async function matterSide(db: Db, scope: Scope): Promise<{ matter: string; side: string } | null> {
  const r = await db.query<{ name: string; client_side: string }>(
    `SELECT m.name, m.client_side FROM matters m
      WHERE m.id = COALESCE(
        $1::uuid,
        (SELECT COALESCE(c.matter_id, cv.matter_id) FROM chats c LEFT JOIN vaults cv ON cv.id = c.vault_id WHERE c.id = $2::uuid),
        (SELECT v.matter_id FROM vaults v WHERE v.id = $3::uuid),
        (SELECT dv.matter_id FROM documents d JOIN vaults dv ON dv.id = d.vault_id WHERE d.id = $4::uuid),
        (SELECT tv.matter_id FROM review_tables t JOIN vaults tv ON tv.id = t.vault_id WHERE t.id = $5::uuid),
        (SELECT COALESCE(pc.matter_id, pv.matter_id) FROM task_plans tp JOIN chats pc ON pc.id = tp.chat_id LEFT JOIN vaults pv ON pv.id = pc.vault_id WHERE tp.id = $6::uuid),
        (SELECT r.matter_id FROM workflow_runs r WHERE r.id = $7::uuid))`,
    [
      scope.matterId ?? null,
      scope.chatId ?? null,
      scope.vaultId ?? null,
      scope.documentId ?? null,
      scope.tableId ?? null,
      scope.planId ?? null,
      scope.runId ?? null,
    ],
  );
  const m = r.rows[0];
  return m?.client_side ? { matter: m.name, side: m.client_side } : null;
}

/** The text of the block. Empty when there is nothing to say. */
export function buildNote(p: FirmProfile, matter: { matter: string; side: string } | null, notes: string[]): string {
  const firm = [
    p.practice_areas && `- Practice areas: ${p.practice_areas}`,
    p.jurisdictions && `- Jurisdictions: ${p.jurisdictions}`,
    matter
      ? `- In this matter (${matter.matter}) the firm acts for the ${matter.side}. Review and draft from the ${matter.side}'s side.`
      : p.usual_side && `- The firm usually acts for the ${p.usual_side}. Review and draft from that side unless told otherwise.`,
    p.industries && `- Industries: ${p.industries}`,
    p.house_style && `- House style: ${p.house_style}`,
  ].filter(Boolean);
  const mine = notes.slice(0, NOTES_IN_PROMPT).map((n) => `- ${n}`);
  return [
    firm.length ? `About the firm you work for:\n${firm.join("\n")}` : "",
    mine.length ? `This lawyer's saved preferences (follow them unless the request says otherwise):\n${mine.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** The block for the firm, person and matter of the current request or job. */
export async function firmNote(): Promise<{ text: string; side: string }> {
  const orgId = currentOrg();
  if (!orgId) return { text: "", side: "" };
  const userId = currentUser();
  const scope = currentScope();
  return withOrg(orgId, async (db) => {
    const p = await getProfile(db);
    const matter = await matterSide(db, scope);
    const on = userId ? await memoryOn(db, userId) : { firm: false, mine: false };
    const notes = userId && on.firm && on.mine ? (await listMemories(db, userId)).map((m) => m.text) : [];
    return { text: buildNote(p, matter, notes), side: matter?.side ?? p.usual_side };
  });
}

/** A system prompt with the firm block added at the end. */
export async function withFirm(system: string): Promise<string> {
  const note = (await firmNote()).text;
  const base = `${system}\n\n${groundRules()}`;
  return note ? `${base}\n\n${note}` : base;
}

/** In demo mode, a line that shows the profile and memory reached the AI. */
export async function demoFirmLine(): Promise<string> {
  const note = await firmNote();
  if (!note.text) return "";
  const notes = note.text.split("\n").filter((l) => l.startsWith("- ")).length;
  return `\n\n_Firm profile used${note.side ? `: acting for the ${note.side}` : ""} (${notes} ${notes === 1 ? "line" : "lines"})._`;
}
