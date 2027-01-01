import "server-only";
import { query, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { ingestFile } from "./vaults";
import { deleteFile } from "./storage";
import type { Source } from "./ai";
import {
  SAMPLE_ANSWER,
  SAMPLE_COLUMNS,
  SAMPLE_FILES,
  SAMPLE_NOTE,
  SAMPLE_QUESTION,
  SAMPLE_TABLE,
  SAMPLE_THREAD,
  SAMPLE_VAULT,
} from "./sample-data";

// The first ten minutes: a sample Vault to look at, and a checklist of things to try.

const TERMINATION_COLUMN = 2;

/**
 * Give a new firm the sample Vault: three made-up contracts, a filled review table and a
 * thread with citations. No AI call is made, so it works in demo mode and costs nothing.
 */
export async function seedSample(orgId: string, userId: string): Promise<string> {
  const vaultId = await withOrg(orgId, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO vaults (org_id, name, description, created_by, visibility, sample) VALUES ($1, $2, $3, $4, 'firm', true) RETURNING id",
      [orgId, SAMPLE_VAULT, SAMPLE_NOTE, userId],
    );
    return r.rows[0].id;
  });
  const uploads = await SAMPLE_FILES.reduce(
    async (prev, f) => [...(await prev), await ingestFile(orgId, userId, vaultId, new File([f.text], f.filename, { type: "text/plain" }))],
    Promise.resolve([] as Awaited<ReturnType<typeof ingestFile>>[]),
  );
  const docIds = uploads.map((u) => u.documentId ?? "");
  if (docIds.some((d) => !d)) throw new Error("Could not add the sample files.");
  await withOrg(orgId, async (db) => {
    await sampleTable(db, orgId, userId, vaultId, docIds);
    await sampleThread(db, orgId, userId, vaultId, docIds);
    await audit(db, orgId, userId, "sample.created", SAMPLE_VAULT, { vaultId });
  });
  return vaultId;
}

async function sampleTable(db: Db, orgId: string, userId: string, vaultId: string, docIds: string[]): Promise<void> {
  const t = await db.query<{ id: string }>("INSERT INTO review_tables (org_id, vault_id, name, created_by) VALUES ($1, $2, $3, $4) RETURNING id", [orgId, vaultId, SAMPLE_TABLE, userId]);
  await SAMPLE_COLUMNS.reduce(async (prev, col, position) => {
    await prev;
    const c = await db.query<{ id: string }>(
      "INSERT INTO review_columns (org_id, table_id, label, question, kind, position) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [orgId, t.rows[0].id, col.label, col.question, col.kind, position],
    );
    await db.query(
      `INSERT INTO review_cells (org_id, column_id, document_id, status, answer, quote, page_no, found)
       SELECT $1, $2, d, 'done', a, q, 1, true FROM unnest($3::uuid[], $4::text[], $5::text[]) AS x(d, a, q)`,
      [orgId, c.rows[0].id, docIds, col.answers.map((a) => a.answer), col.answers.map((a) => a.quote)],
    );
  }, Promise.resolve());
}

async function sampleThread(db: Db, orgId: string, userId: string, vaultId: string, docIds: string[]): Promise<void> {
  const chat = await db.query<{ id: string }>(
    `INSERT INTO chats (org_id, user_id, vault_id, title, sources, sample) VALUES ($1, $2, $3, $4, '{"vault": true}'::jsonb, true) RETURNING id`,
    [orgId, userId, vaultId, SAMPLE_THREAD],
  );
  const sources: Source[] = docIds.map((documentId, i) => ({
    n: i + 1,
    documentId,
    vaultId,
    filename: SAMPLE_FILES[i].filename,
    page: 1,
    text: SAMPLE_COLUMNS[TERMINATION_COLUMN].answers[i].quote,
    kind: "vault",
  }));
  await db.query(
    `INSERT INTO messages (org_id, chat_id, role, content, created_at) VALUES ($1, $2, 'user', $3, now() - interval '1 second')`,
    [orgId, chat.rows[0].id, SAMPLE_QUESTION],
  );
  await db.query("INSERT INTO messages (org_id, chat_id, role, content, sources) VALUES ($1, $2, 'assistant', $3, $4)", [orgId, chat.rows[0].id, SAMPLE_ANSWER, JSON.stringify(sources)]);
}

/** Delete the sample Vault, its files and the sample thread. Returns how many Vaults went. */
export async function removeSample(orgId: string, userId: string): Promise<number> {
  const { removed, keys } = await withOrg(orgId, async (db) => {
    const files = await db.query<{ storage_key: string }>(
      "SELECT d.storage_key FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE v.sample AND d.storage_key <> ''",
    );
    await db.query("UPDATE chats SET shared = false WHERE vault_id IN (SELECT id FROM vaults WHERE sample)");
    const v = await db.query("DELETE FROM vaults WHERE sample");
    await db.query("DELETE FROM chats WHERE sample");
    if (v.rowCount) await audit(db, orgId, userId, "sample.removed", SAMPLE_VAULT);
    return { removed: v.rowCount ?? 0, keys: files.rows.map((f) => f.storage_key) };
  });
  await Promise.all(keys.map((k) => deleteFile(k)));
  return removed;
}

export async function hasSample(db: Db): Promise<string | null> {
  const r = await db.query<{ id: string }>("SELECT id FROM vaults WHERE sample LIMIT 1");
  return r.rows[0]?.id ?? null;
}

// ---------------------------------------------------------------------------
// Getting-started checklist
// ---------------------------------------------------------------------------

export const STEPS = ["upload", "ask", "workflow", "invite", "connect"] as const;
export type Step = (typeof STEPS)[number];

export const STEP_TEXT: Record<Step, { title: string; href: string }> = {
  upload: { title: "Upload a file to a Vault", href: "/vault" },
  ask: { title: "Ask a question about your files", href: "/chat" },
  workflow: { title: "Run a workflow", href: "/workflows" },
  invite: { title: "Invite a colleague", href: "/settings#members" },
  connect: { title: "Connect Google Drive or SharePoint", href: "/settings#connections" },
};

/** Which steps the firm has done. The sample Vault and thread do not count. */
export async function firmProgress(db: Db, orgId: string): Promise<Record<Step, boolean>> {
  const r = await db.query<Record<Step, boolean>>(
    `SELECT
       EXISTS (SELECT 1 FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE NOT v.sample) AS upload,
       EXISTS (SELECT 1 FROM messages m JOIN chats c ON c.id = m.chat_id WHERE NOT c.sample AND m.role = 'user') AS ask,
       EXISTS (SELECT 1 FROM workflow_runs) AS workflow,
       ((SELECT count(*) FROM memberships WHERE org_id = $1) > 1 OR EXISTS (SELECT 1 FROM member_invites WHERE org_id = $1)) AS invite,
       EXISTS (SELECT 1 FROM connections) AS connect`,
    [orgId],
  );
  return r.rows[0];
}

export type Checklist = { done: Record<Step, boolean>; left: number; sampleVaultId: string | null };

/** The checklist for this person, or null when it is finished or hidden. */
export async function checklistFor(db: Db, orgId: string, userId: string): Promise<Checklist | null> {
  const hidden = await db.query<{ checklist_hidden: boolean }>("SELECT checklist_hidden FROM memberships WHERE org_id = $1 AND user_id = $2", [orgId, userId]);
  if (hidden.rows[0]?.checklist_hidden) return null;
  const done = await firmProgress(db, orgId);
  const left = STEPS.filter((s) => !done[s]).length;
  if (!left) return null;
  return { done, left, sampleVaultId: await hasSample(db) };
}

export async function hideChecklist(orgId: string, userId: string): Promise<void> {
  await query("UPDATE memberships SET checklist_hidden = true WHERE org_id = $1 AND user_id = $2", [orgId, userId]);
}
