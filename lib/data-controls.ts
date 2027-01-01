import "server-only";
import { safeName, uniquePath } from "./zip-names";
import { forgetNango } from "./nango";
import { COUNTED_SQL } from "./facts";
import { getProfile } from "./firm-profile";
import { listForms } from "./standard-forms";
import { createHash } from "node:crypto";
import JSZip from "jszip";
import { isWalled, requireMatter, visibleVaultSql } from "./access";
import { notify } from "./notifications";
import { query, withOrg, withTx, type Db } from "./db";
import { audit } from "./audit";
import { deleteFile, getFile, listFiles, putFile } from "./storage";
import { enqueue } from "./jobs";
import { escapeHtml, sendEmail } from "./email";
import { toCsv } from "./review";
import type { DemandSource } from "./demand-check";
import { REQUEST_LABEL, waiting, type RequestItem } from "./request-items";
import { letterFor, type LetterKind } from "./request-letters";
import { requestsToExport, type ExportedRequest } from "./request-store";
import { cancelNow, queueRenewal, syncRenewal } from "./billing";
import { BAD_REQUEST, HttpError, notFound } from "./errors";

// Retention rules, full exports and closing a firm.

const DAY_MS = 86_400_000;
const EXPORT_HOURS = 24;
const CLOSE_DAYS = 30;
const UPCOMING_DAYS = 30;
const MAX_RETENTION_DAYS = 36_500;
const ERROR_MAX = 300;
const CSV_BOM = "\uFEFF";

const EXPORT_ATTEMPTS = 2;
const GONE = 410;

function appUrl(): string {
  const url = process.env.APP_URL ?? "http://localhost:3000";
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

/** Run a step of the nightly job; log a failure and go on with the rest. */
async function logged(label: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    console.error(label, err);
  }
}

// ---------------------------------------------------------------------------
// Retention
// ---------------------------------------------------------------------------

export type DueMatter = {
  id: string;
  name: string;
  closed_at: Date;
  due_at: Date;
  vaults: number;
  files: number;
  threads: number;
  tables: number;
  spaces: number;
};

export type RetentionView = { days: number | null; due: DueMatter[]; held: number };

/** The firm's retention rule and the closed matters it clears now or in the next 30 days. */
export async function retentionView(orgId: string): Promise<RetentionView> {
  const days = (await query<{ retention_days: number | null }>("SELECT retention_days FROM organizations WHERE id = $1", [orgId]))[0]?.retention_days ?? null;
  if (days === null) return { days, due: [], held: 0 };
  return withOrg(orgId, async (db) => {
    const due = await dueMatters(db, days, UPCOMING_DAYS);
    const held = await db.query<{ n: string }>(
      "SELECT count(*) AS n FROM matters WHERE status = 'closed' AND purged_at IS NULL AND hold AND closed_at + make_interval(days => $1) <= now() + make_interval(days => $2)",
      [days, UPCOMING_DAYS],
    );
    return { days, due, held: Number(held.rows[0]?.n ?? 0) };
  });
}

async function dueMatters(db: Db, days: number, aheadDays: number): Promise<DueMatter[]> {
  const r = await db.query<DueMatter & { vaults: string; files: string; threads: string; tables: string; spaces: string }>(
    `SELECT m.id, m.name, m.closed_at, m.closed_at + make_interval(days => $1) AS due_at,
            (SELECT count(*) FROM vaults v WHERE v.matter_id = m.id) AS vaults,
            (SELECT count(*) FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE v.matter_id = m.id) AS files,
            (SELECT count(*) FROM chats c WHERE c.matter_id = m.id OR c.vault_id IN (SELECT id FROM vaults WHERE matter_id = m.id)) AS threads,
            (SELECT count(*) FROM review_tables t JOIN vaults v ON v.id = t.vault_id WHERE v.matter_id = m.id) AS tables,
            (SELECT count(*) FROM spaces s WHERE s.matter_id = m.id) AS spaces
       FROM matters m
      WHERE m.status = 'closed' AND m.purged_at IS NULL AND NOT m.hold AND m.closed_at IS NOT NULL
        AND m.closed_at + make_interval(days => $1) <= now() + make_interval(days => $2)
      ORDER BY due_at`,
    [days, aheadDays],
  );
  return r.rows.map((m) => ({
    ...m,
    vaults: Number(m.vaults),
    files: Number(m.files),
    threads: Number(m.threads),
    tables: Number(m.tables),
    spaces: Number(m.spaces),
  }));
}

/** Set how many days after a matter closes its work is deleted. null keeps everything. */
export async function setRetention(orgId: string, userId: string, days: number | null): Promise<void> {
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_RETENTION_DAYS)) {
    throw new HttpError(BAD_REQUEST, "Retention must be a whole number of days, from 1 to 36500, or off.");
  }
  await query("UPDATE organizations SET retention_days = $2 WHERE id = $1", [orgId, days]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "firm.retention", days === null ? "Keep everything" : `Delete ${days} days after a matter closes`, { days }));
}

/** Delete everything filed under one matter. Each file, thread and table is audited. Returns storage keys to remove. */
async function clearMatter(db: Db, orgId: string, matter: DueMatter, userId: string | null): Promise<string[]> {
  const files = await db.query<{ id: string; filename: string; storage_key: string; vault: string }>(
    `SELECT d.id, d.filename, d.storage_key, v.name AS vault FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE v.matter_id = $1`,
    [matter.id],
  );
  const versions = await db.query<{ storage_key: string }>(
    `SELECT dv.storage_key FROM document_versions dv JOIN documents d ON d.id = dv.document_id JOIN vaults v ON v.id = d.vault_id WHERE v.matter_id = $1`,
    [matter.id],
  );
  const uploads = await db.query<{ storage_key: string }>(
    `SELECT u.storage_key FROM space_uploads u JOIN spaces s ON s.id = u.space_id WHERE s.matter_id = $1
     UNION ALL
     SELECT i.storage_key FROM upload_items i JOIN vaults v ON v.id = i.vault_id
      WHERE v.matter_id = $1 AND i.status IN ('waiting', 'uploaded', 'processing', 'failed')`,
    [matter.id],
  );
  const chats = await db.query<{ id: string; title: string }>(
    "SELECT id, title FROM chats WHERE matter_id = $1 OR vault_id IN (SELECT id FROM vaults WHERE matter_id = $1)",
    [matter.id],
  );
  const tables = await db.query<{ id: string; name: string }>(
    "SELECT t.id, t.name FROM review_tables t JOIN vaults v ON v.id = t.vault_id WHERE v.matter_id = $1",
    [matter.id],
  );
  const detail = { matterId: matter.id, matter: matter.name };
  await Promise.all([
    ...files.rows.map((f) => audit(db, orgId, userId, "retention.file_deleted", f.filename, { ...detail, documentId: f.id, vault: f.vault })),
    ...chats.rows.map((c) => audit(db, orgId, userId, "retention.thread_deleted", c.title, { ...detail, chatId: c.id })),
    ...tables.rows.map((t) => audit(db, orgId, userId, "retention.table_deleted", t.name, { ...detail, tableId: t.id })),
  ]);
  await db.query("DELETE FROM chats WHERE matter_id = $1 OR vault_id IN (SELECT id FROM vaults WHERE matter_id = $1)", [matter.id]);
  // A run that also used files from a matter on legal hold stays.
  await db.query(
    "DELETE FROM workflow_runs r WHERE (r.matter_id = $1 OR $1 = ANY(r.file_matters)) AND NOT EXISTS (SELECT 1 FROM unnest(r.file_matters || r.matter_id) AS m WHERE matter_on_hold(m))",
    [matter.id],
  );
  await db.query("DELETE FROM spaces WHERE matter_id = $1", [matter.id]);
  await db.query("DELETE FROM vaults WHERE matter_id = $1", [matter.id]);
  // The matter itself stays, so its injury case and letter have to be deleted by name.
  await db.query("DELETE FROM demands WHERE matter_id = $1", [matter.id]);
  await db.query("DELETE FROM injury_cases WHERE matter_id = $1", [matter.id]);
  await db.query("UPDATE matters SET purged_at = now() WHERE id = $1", [matter.id]);
  await audit(db, orgId, userId, "retention.matter_cleared", matter.name, {
    ...detail,
    files: files.rows.length,
    threads: chats.rows.length,
    tables: tables.rows.length,
  });
  return [...files.rows, ...versions.rows, ...uploads.rows].map((f) => f.storage_key).filter(Boolean);
}

/** Apply the firm's retention rule now. Returns how many matters were cleared. */
export async function runRetention(orgId: string, userId: string | null = null): Promise<number> {
  const days = (await query<{ retention_days: number | null }>("SELECT retention_days FROM organizations WHERE id = $1 AND delete_after IS NULL", [orgId]))[0]?.retention_days ?? null;
  if (days === null) return 0;
  const keys = await withOrg(orgId, async (db) => {
    const due = await dueMatters(db, days, 0);
    return due.reduce<Promise<string[]>>(async (acc, m) => [...(await acc), ...(await clearMatter(db, orgId, m, userId))], Promise.resolve([]));
  });
  await Promise.all(keys.map((k) => deleteFile(k)));
  const cleared = await withOrg(orgId, async (db) => (await db.query("SELECT 1 FROM matters WHERE purged_at > now() - interval '1 minute'")).rowCount ?? 0);
  return cleared;
}

// ---------------------------------------------------------------------------
// Full export
// ---------------------------------------------------------------------------

export type ExportRow = {
  id: string;
  status: "queued" | "ready" | "failed";
  size_bytes: number;
  file_count: number;
  error: string;
  created_at: Date;
  expires_at: Date | null;
};

/** One matter as one person sees it. null is the whole firm, for its owner. */
type Reach = { matterId: string; userId: string } | null;

/** The two ids every export query takes as $1 and $2. */
const reachIds = (reach: Reach) => [reach?.matterId ?? null, reach?.userId ?? null];

/** SQL: this Vault is in the export. A matter's export holds only the Vaults the person asking may open. */
const inReach = (v: string) => `($1::uuid IS NULL OR (${v}.matter_id = $1 AND ${visibleVaultSql(v, "$2::uuid")}))`;

/** Finished exports of the whole firm, or the ones this person made of one matter. */
export async function listExports(orgId: string, reach: Reach = null): Promise<ExportRow[]> {
  return withOrg(orgId, async (db) =>
    (
      await db.query<ExportRow & { size_bytes: string }>(
        `SELECT id, status, size_bytes, file_count, error, created_at, expires_at FROM data_exports
          WHERE matter_id IS NOT DISTINCT FROM $1::uuid AND ($2::uuid IS NULL OR requested_by = $2) ORDER BY created_at DESC LIMIT 5`,
        reachIds(reach),
      )
    ).rows.map((r) => ({ ...r, size_bytes: Number(r.size_bytes) })),
  );
}

/** Start an export of the firm, or of one matter. Only one of each runs at a time. */
export async function requestExport(orgId: string, userId: string, matterId: string | null = null): Promise<string> {
  const id = await withOrg(orgId, async (db) => {
    const running = await db.query<{ id: string }>(
      "SELECT id FROM data_exports WHERE status = 'queued' AND matter_id IS NOT DISTINCT FROM $1::uuid AND ($1::uuid IS NULL OR requested_by = $2) LIMIT 1",
      [matterId, userId],
    );
    if (running.rows[0]) return running.rows[0].id;
    const r = await db.query<{ id: string }>("INSERT INTO data_exports (org_id, requested_by, matter_id) VALUES ($1, $2, $3) RETURNING id", [orgId, userId, matterId]);
    await audit(db, orgId, userId, "export.requested", await exportTitle(db, matterId), matterId ? { matterId } : {});
    return r.rows[0].id;
  });
  await enqueue("data-export", orgId, { exportId: id, userId }, { uniqueKey: `export:${id}`, maxAttempts: EXPORT_ATTEMPTS });
  return id;
}

const FULL_EXPORT = "Full export";

/** What an export holds, in words: the matter's name, or "Full export". */
async function exportTitle(db: Db, matterId: string | null): Promise<string> {
  if (!matterId) return FULL_EXPORT;
  return (await db.query<{ name: string }>("SELECT name FROM matters WHERE id = $1", [matterId])).rows[0]?.name ?? "A matter";
}

type ZipFile = { path: string; key: string };

async function exportFiles(db: Db, reach: Reach): Promise<ZipFile[]> {
  const used = new Map<string, number>();
  const docs = await db.query<{ filename: string; storage_key: string; vault: string }>(
    `SELECT d.filename, d.storage_key, v.name AS vault FROM documents d JOIN vaults v ON v.id = d.vault_id
      WHERE ${inReach("v")} ORDER BY v.name, d.filename`,
    reachIds(reach),
  );
  const versions = await db.query<{ filename: string; storage_key: string; vault: string; version: number }>(
    `SELECT dv.filename, dv.storage_key, dv.version, v.name AS vault
       FROM document_versions dv JOIN documents d ON d.id = dv.document_id JOIN vaults v ON v.id = d.vault_id
      WHERE ${inReach("v")} ORDER BY v.name, dv.filename, dv.version`,
    reachIds(reach),
  );
  const uploads = await db.query<{ filename: string; storage_key: string; space: string }>(
    "SELECT u.filename, u.storage_key, s.name AS space FROM space_uploads u JOIN spaces s ON s.id = u.space_id WHERE $1::uuid IS NULL OR s.matter_id = $1 ORDER BY s.name, u.filename",
    [reach?.matterId ?? null],
  );
  return [
    ...docs.rows.map((d) => ({ path: uniquePath(used, `files/${safeName(d.vault)}/${safeName(d.filename)}`), key: d.storage_key })),
    ...versions.rows.map((v) => ({ path: uniquePath(used, `files/${safeName(v.vault)}/older versions/v${v.version} - ${safeName(v.filename)}`), key: v.storage_key })),
    ...uploads.rows.map((u) => ({ path: uniquePath(used, `space uploads/${safeName(u.space)}/${safeName(u.filename)}`), key: u.storage_key })),
  ].filter((f) => f.key);
}

async function threadFiles(db: Db, reach: Reach): Promise<{ path: string; text: string }[]> {
  const used = new Map<string, number>();
  const chats = await db.query<{ id: string; title: string; author: string | null; created_at: Date }>(
    `SELECT c.id, c.title, u.name AS author, c.created_at FROM chats c LEFT JOIN users u ON u.id = c.user_id LEFT JOIN vaults v ON v.id = c.vault_id
      WHERE $1::uuid IS NULL
         OR ((c.matter_id = $1 OR v.matter_id = $1) AND (c.user_id = $2::uuid OR (c.shared AND (c.vault_id IS NULL OR ${visibleVaultSql("v", "$2::uuid")}))))
      ORDER BY c.created_at`,
    reachIds(reach),
  );
  const messages = await db.query<{ chat_id: string; role: string; content: string; edited: string | null; created_at: Date }>(
    "SELECT chat_id, role, content, edited, created_at FROM messages WHERE chat_id = ANY($1::uuid[]) ORDER BY created_at",
    [chats.rows.map((c) => c.id)],
  );
  const byChat = Map.groupBy(messages.rows, (m) => m.chat_id);
  return chats.rows.map((c) => ({
    path: uniquePath(used, `threads/${safeName(c.title || "Untitled thread")}.md`),
    text: [
      `# ${c.title || "Untitled thread"}`,
      "",
      `Started by ${c.author ?? "a former member"} on ${c.created_at.toISOString()}`,
      "",
      ...(byChat.get(c.id) ?? []).flatMap((m) => [`## ${m.role === "user" ? "Question" : "Answer"} (${m.created_at.toISOString()})`, "", m.content, "", ...(m.edited === null ? [] : ["### Edited version", "", m.edited, ""])]),
    ].join("\n"),
  }));
}

async function tableFiles(db: Db, reach: Reach): Promise<{ path: string; text: string }[]> {
  const used = new Map<string, number>();
  const tables = await db.query<{ id: string; name: string; vault: string }>(
    `SELECT t.id, t.name, v.name AS vault FROM review_tables t JOIN vaults v ON v.id = t.vault_id WHERE ${inReach("v")} ORDER BY v.name, t.name`,
    reachIds(reach),
  );
  const ids = [tables.rows.map((t) => t.id)];
  const columns = await db.query<{ id: string; table_id: string; label: string }>("SELECT id, table_id, label FROM review_columns WHERE table_id = ANY($1::uuid[]) ORDER BY position", ids);
  const cells = await db.query<{ column_id: string; document_id: string; filename: string; answer: string; quote: string; page_no: number | null; found: boolean; status: string }>(
    `SELECT c.column_id, c.document_id, d.filename, c.answer, c.quote, c.page_no, c.found, c.status
       FROM review_cells c JOIN documents d ON d.id = c.document_id JOIN review_columns col ON col.id = c.column_id
      WHERE col.table_id = ANY($1::uuid[]) ORDER BY d.filename`,
    ids,
  );
  const comments = await db.query<{ table_id: string; filename: string; label: string | null; author: string | null; body: string; created_at: Date; resolved_at: Date | null }>(
    `SELECT c.table_id, d.filename, col.label, u.name AS author, c.body, c.created_at, c.resolved_at
       FROM review_comments c JOIN documents d ON d.id = c.document_id
       LEFT JOIN review_columns col ON col.id = c.column_id LEFT JOIN users u ON u.id = c.user_id
      WHERE c.table_id = ANY($1::uuid[]) ORDER BY c.created_at`,
    ids,
  );
  const commentsByTable = Map.groupBy(comments.rows, (c) => c.table_id);
  const colsByTable = Map.groupBy(columns.rows, (c) => c.table_id);
  const cellAt = new Map(cells.rows.map((c) => [`${c.column_id}:${c.document_id}`, c]));
  return tables.rows.map((t) => {
    const cols = colsByTable.get(t.id) ?? [];
    const colIds = new Set(cols.map((c) => c.id));
    const docs = new Map(cells.rows.filter((c) => colIds.has(c.column_id)).map((c) => [c.document_id, c.filename]));
    const header = ["Document", ...cols.flatMap((c) => [c.label, `${c.label} - quote`, `${c.label} - page`])];
    const rows = Array.from(docs.entries()).map(([docId, filename]) => [
      filename,
      ...cols.flatMap((c) => {
        const cell = cellAt.get(`${c.id}:${docId}`);
        if (!cell) return ["", "", ""];
        if (cell.status === "error") return ["Error", "", ""];
        return [cell.found ? cell.answer : "Not found", cell.quote, cell.page_no ? String(cell.page_no) : ""];
      }),
    ]);
    const notes = (commentsByTable.get(t.id) ?? []).map((c) => [c.filename, c.label ?? "", c.author ?? "", c.created_at.toISOString(), c.resolved_at ? "Resolved" : "Open", c.body]);
    const files = [{ path: uniquePath(used, `review tables/${safeName(t.vault)}/${safeName(t.name)}.csv`), text: CSV_BOM + toCsv([header, ...rows]) }];
    if (!notes.length) return files;
    const noteHeader = ["Document", "Column", "Author", "Written", "Status", "Comment"];
    return [...files, { path: uniquePath(used, `review tables/${safeName(t.vault)}/${safeName(t.name)} - comments.csv`), text: CSV_BOM + toCsv([noteHeader, ...notes]) }];
  }).flat();
}

const STATUS_WORD: Record<string, string> = { meets: "Meets", fallback: "Fallback", fails: "Fails", missing: "Missing", unchecked: "Needs review" };

/** Each playbook as Markdown. */
async function playbookFiles(db: Db): Promise<{ path: string; text: string }[]> {
  const used = new Map<string, number>();
  const books = await db.query<{ id: string; name: string; contract_type: string; description: string }>("SELECT id, name, contract_type, description FROM playbooks ORDER BY name");
  const rules = await db.query<{ playbook_id: string; clause: string; preferred: string; fallback: string; never: string; sample: string }>(
    "SELECT playbook_id, clause, preferred, fallback, never, sample FROM playbook_rules ORDER BY position",
  );
  const byBook = Map.groupBy(rules.rows, (r) => r.playbook_id);
  return books.rows.map((b) => ({
    path: uniquePath(used, `playbooks/${safeName(b.name)}.md`),
    text: [
      `# ${b.name}`,
      b.contract_type && `Contract type: ${b.contract_type}`,
      b.description,
      "",
      ...(byBook.get(b.id) ?? []).flatMap((r) => [`## ${r.clause}`, `- Preferred: ${r.preferred}`, `- Fallback: ${r.fallback}`, `- Never OK: ${r.never}`, r.sample && `- Sample: ${r.sample}`, ""]),
    ].join("\n"),
  }));
}

/** Each playbook check of a file. */
async function checkFiles(db: Db, reach: Reach): Promise<{ path: string; text: string }[]> {
  const used = new Map<string, number>();
  const checks = await db.query<{ playbook: string; created_at: Date; results: { clause: string; status: string; quote: string; reason: string }[]; filename: string; vault: string }>(
    `SELECT r.playbook, r.created_at, r.results, d.filename, v.name AS vault
       FROM playbook_reviews r JOIN documents d ON d.id = r.document_id JOIN vaults v ON v.id = d.vault_id
      WHERE ${inReach("v")} ORDER BY r.created_at`,
    reachIds(reach),
  );
  return checks.rows.map((c) => ({
    path: uniquePath(used, `playbook checks/${safeName(c.vault)}/${safeName(c.filename)} - ${safeName(c.playbook)}.md`),
    text: [
      `# ${c.filename} checked against ${c.playbook}`,
      `Checked on ${c.created_at.toISOString()}`,
      "",
      ...c.results.flatMap((r) => [`## ${r.clause}: ${STATUS_WORD[r.status] ?? r.status}`, r.reason, r.quote && `> ${r.quote}`, ""]),
    ].join("\n"),
  }));
}

/** The firm profile, the standard forms, and how often each playbook rule's fixes were applied. */
async function firmProfileText(db: Db): Promise<string> {
  const p = await getProfile(db);
  const forms = await listForms(db, null);
  const stats = await db.query<{ playbook: string; clause: string; accepted: number; skipped: number }>(
    `SELECT p.name AS playbook, r.clause, count(*) FILTER (WHERE c.accepted)::int AS accepted, count(*) FILTER (WHERE NOT c.accepted)::int AS skipped
       FROM playbook_choices c JOIN playbook_rules r ON r.id = c.rule_id JOIN playbooks p ON p.id = c.playbook_id
      GROUP BY p.name, r.clause ORDER BY p.name, r.clause`,
  );
  return [
    "# Firm profile",
    `- Practice areas: ${p.practice_areas}`,
    `- Jurisdictions: ${p.jurisdictions}`,
    `- Usual side: ${p.usual_side}`,
    `- Client industries: ${p.industries}`,
    `- House style: ${p.house_style}`,
    `- Memory notes allowed: ${p.memory_on ? "yes" : "no"}`,
    "",
    "# Standard forms",
    ...forms.map((f) => `- ${f.contract_type}: ${f.filename}`),
    "",
    "# Playbook fixes applied and skipped",
    ...stats.rows.map((r) => `- ${r.playbook} / ${r.clause}: applied ${r.accepted}, skipped ${r.skipped}`),
    "",
  ].join("\n");
}

/** The audit log, or the events that name one matter. */
async function auditCsv(db: Db, matterId: string | null): Promise<string> {
  const r = await db.query<{ created_at: Date; actor: string; action: string; target: string; detail: unknown }>(
    "SELECT created_at, actor, action, target, detail FROM audit_events WHERE $1::text IS NULL OR detail->>'matterId' = $1 ORDER BY created_at, id",
    [matterId],
  );
  return CSV_BOM + toCsv([["When (UTC)", "Who", "Action", "Target", "Detail"], ...r.rows.map((e) => [e.created_at.toISOString(), e.actor, e.action, e.target, JSON.stringify(e.detail)])]);
}

/** Every fact in every Vault: litigation events, and the visits and bills of injury cases. */
async function factsCsv(db: Db, reach: Reach): Promise<string> {
  const r = await db.query<Record<"vault" | "date" | "kind" | "description" | "people" | "issue" | "provider" | "amount" | "filename" | "page" | "quote" | "counted" | "edited" | "check", string>>(
    `SELECT v.name AS vault, COALESCE(f.happened_on::text, f.date_text) AS date, f.kind, f.description, f.issue, f.provider, COALESCE(f.amount::text, '') AS amount,
            COALESCE((SELECT string_agg(e.name, '; ' ORDER BY e.name) FROM fact_entities e WHERE e.id = ANY(f.entity_ids)), '') AS people,
            COALESCE(d.filename, '') AS filename, COALESCE(f.page::text, '') AS page, f.quote,
            CASE WHEN ${COUNTED_SQL} THEN 'yes' ELSE 'no' END AS counted, CASE WHEN f.edited_by IS NULL THEN 'no' ELSE 'yes' END AS edited,
            CASE WHEN f.needs_review THEN 'yes' ELSE 'no' END AS check
       FROM facts f JOIN vaults v ON v.id = f.vault_id LEFT JOIN documents d ON d.id = f.document_id
      WHERE ${inReach("v")} ORDER BY v.name, f.happened_on NULLS LAST, f.created_at`,
    reachIds(reach),
  );
  const header = ["Vault", "Date", "Kind", "What happened", "People", "Issue", "Provider", "Amount", "File", "Page", "Quote", "Counted in the total", "Added or changed by a person", "Still to check"];
  return CSV_BOM + toCsv([header, ...r.rows.map((f) => [f.vault, f.date, f.kind, f.description, f.people, f.issue, f.provider, f.amount, f.filename, f.page, f.quote, f.counted, f.edited, f.check])]);
}

async function injuryCsv(db: Db, reach: Reach): Promise<string> {
  const r = await db.query<Record<"matter" | "stage" | "incident_date" | "incident" | "state" | "insurer" | "claim_number" | "policy_limit" | "sol_date" | "filed" | "amount", string>>(
    `SELECT m.name AS matter, c.stage, COALESCE(c.incident_date::text, '') AS incident_date, c.incident, c.state, c.insurer, c.claim_number, COALESCE(c.policy_limit::text, '') AS policy_limit,
            COALESCE(c.sol_date::text, '') AS sol_date, CASE WHEN c.sol_done_at IS NULL THEN 'no' ELSE 'yes' END AS filed, COALESCE(d.amount::text, '') AS amount
       FROM injury_cases c JOIN matters m ON m.id = c.matter_id LEFT JOIN demands d ON d.matter_id = m.id
      WHERE $1::uuid IS NULL OR m.id = $1 ORDER BY m.name`,
    [reach?.matterId ?? null],
  );
  const header = ["Matter", "Stage", "Date of loss", "What happened", "State", "Insurance company", "Claim number", "Policy limit", "Limitations date", "Suit filed", "Demand amount"];
  return CSV_BOM + toCsv([header, ...r.rows.map((c) => [c.matter, c.stage, c.incident_date, c.incident, c.state, c.insurer, c.claim_number, c.policy_limit, c.sol_date, c.filed, c.amount])]);
}

/** What people decided about records that looked missing. */
async function missingCsv(db: Db, reach: Reach): Promise<string> {
  const r = await db.query<Record<"matter" | "label" | "status" | "reason" | "filename" | "who" | "day", string>>(
    `SELECT m.name AS matter, a.label, a.status, a.reason, COALESCE(d.filename, '') AS filename, COALESCE(u.name, '') AS who, a.created_at::date::text AS day
       FROM record_answers a JOIN matters m ON m.id = a.matter_id LEFT JOIN documents d ON d.id = a.document_id LEFT JOIN users u ON u.id = a.created_by
      WHERE $1::uuid IS NULL OR m.id = $1 GROUP BY m.name, a.label, a.status, a.reason, d.filename, u.name, a.created_at ORDER BY m.name, a.created_at`,
    [reach?.matterId ?? null],
  );
  const header = ["Matter", "What looked missing", "Decision", "Reason", "File that covers it", "Decided by", "Date"];
  return CSV_BOM + toCsv([header, ...r.rows.map((a) => [a.matter, a.label, a.status === "covered" ? "Covered by a file" : "Not needed", a.reason, a.filename, a.who, a.day])]);
}

const ASKED_BY: Record<LetterKind, string> = { firm: "The firm", patient: "The client" };

/** Who was asked for which records, and how far each request got. */
function requestsCsv(rows: ExportedRequest[]): string {
  const header = ["Matter", "Provider", "Asked by", "Status", "Sent", "Reply due", "Second letter sent", "Asked for", "Still missing", "Note"];
  const list = (items: RequestItem[]) => items.map((i) => i.left || i.ask).join("; ");
  return csv(
    header,
    rows.map((r) => [r.matter, r.provider, ASKED_BY[r.kind], REQUEST_LABEL[r.status], r.sent_on ?? "", r.due_on ?? "", r.second_sent_on ?? "", r.items.map((i) => i.ask).join("; "), list(r.items.filter(waiting)), r.note]),
  );
}

/** Each records request as the letter it is, with the second letter in a file of its own. */
function requestFiles(rows: ExportedRequest[]): TextFile[] {
  const used = new Map<string, number>();
  const today = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
  return rows.flatMap((r) => {
    const file = (second: boolean) => ({ path: uniquePath(used, `request letters/${safeName(`${r.matter} - ${r.provider}${second ? " - second letter" : ""}`)}.txt`), text: letterFor(r, second, today) });
    return [file(false), ...(r.second_sent_on ? [file(true)] : [])];
  });
}

/** Each demand letter as a Markdown file, with the sources under each section. */
async function letterFiles(db: Db, reach: Reach): Promise<{ path: string; text: string }[]> {
  const r = await db.query<{ demand_id: string; matter: string; title: string; status: string; body: string; sources: DemandSource[] }>(
    `SELECT s.demand_id, m.name AS matter, s.title, s.status, s.body, s.sources
       FROM demand_sections s JOIN demands d ON d.id = s.demand_id JOIN matters m ON m.id = d.matter_id
      WHERE s.body <> '' AND ($1::uuid IS NULL OR m.id = $1) ORDER BY m.name, s.demand_id, s.position`,
    [reach?.matterId ?? null],
  );
  const used = new Map<string, number>();
  const ids = [...new Set(r.rows.map((s) => s.demand_id))];
  const letters = ids.map((id) => r.rows.filter((s) => s.demand_id === id));
  return letters.map((sections) => ({
    path: uniquePath(used, `demand letters/${safeName(sections[0].matter)}.md`),
    text: [
      `# Demand letter: ${sections[0].matter}`,
      ...sections.flatMap((s) => [
        "",
        `## ${s.title} (${s.status})`,
        "",
        s.body,
        ...(s.sources.length ? ["", "Sources:", ...s.sources.map((x, i) => `- [${i + 1}] ${x.filename}${x.page ? `, page ${x.page}` : ""}: “${x.quote}”`)] : []),
      ]),
      "",
    ].join("\n"),
  }));
}

type TextFile = { path: string; text: string };

const csv = (header: string[], rows: string[][]) => CSV_BOM + toCsv([header, ...rows]);

async function mattersCsv(db: Db, reach: Reach): Promise<string> {
  const r = await db.query<{ number: string; name: string; client: string; status: string; hold: boolean; opened_at: Date; closed_at: Date | null; client_side: string }>(
    "SELECT number, name, client, status, hold, opened_at, closed_at, client_side FROM matters WHERE $1::uuid IS NULL OR id = $1 ORDER BY opened_at",
    [reach?.matterId ?? null],
  );
  return csv(
    ["Number", "Name", "Client", "Status", "Legal hold", "Opened", "Closed", "We act for"],
    r.rows.map((m) => [m.number, m.name, m.client, m.status, m.hold ? "yes" : "no", m.opened_at.toISOString(), m.closed_at?.toISOString() ?? "", m.client_side]),
  );
}

async function datesCsv(db: Db, reach: Reach): Promise<string> {
  const r = await db.query<{ vault: string; filename: string; kind: string; label: string; value: string; due_on: string | null; party: string; quote: string; fixed: boolean; done: boolean }>(
    `SELECT v.name AS vault, d.filename, t.kind, t.label, t.value, to_char(t.due_on, 'YYYY-MM-DD') AS due_on, t.party, t.quote, (t.edited_by IS NOT NULL) AS fixed,
            EXISTS (SELECT 1 FROM date_alerts a WHERE a.term_id = t.id AND a.due_on = t.due_on AND a.done_at IS NOT NULL) AS done
       FROM contract_terms t JOIN documents d ON d.id = t.document_id JOIN vaults v ON v.id = d.vault_id
      WHERE ${inReach("v")} ORDER BY v.name, d.filename, t.due_on NULLS LAST`,
    reachIds(reach),
  );
  return csv(
    ["Vault", "File", "Kind", "Term", "Value", "Date", "Party", "Quote", "Fixed by a person", "Done"],
    r.rows.map((t) => [t.vault, t.filename, t.kind, t.label, t.value, t.due_on ?? "", t.party, t.quote, t.fixed ? "yes" : "no", t.done ? "yes" : "no"]),
  );
}

async function watchesCsv(db: Db): Promise<string> {
  const r = await db.query<{ topic: string; source: string; ref: string | null; title: string | null; url: string | null; published_on: string | null }>(
    `SELECT w.topic, w.source, h.ref, h.title, h.url, to_char(h.published_on, 'YYYY-MM-DD') AS published_on
       FROM reg_watches w LEFT JOIN reg_hits h ON h.watch_id = w.id ORDER BY w.topic, h.published_on DESC NULLS LAST`,
  );
  return csv(["Topic", "Source", "Reference", "Title", "Link", "Published"], r.rows.map((w) => [w.topic, w.source, w.ref ?? "", w.title ?? "", w.url ?? "", w.published_on ?? ""]));
}

const HASH_LIST = "SHA256SUMS.txt";

const HASH_NOTE = [
  `${HASH_LIST}    the SHA-256 fingerprint of every other file here, to show that nothing changed`,
  "",
  `To check the files yourself, unzip them and run "sha256sum -c ${HASH_LIST}" (Linux) or "shasum -a 256 -c ${HASH_LIST}" (Mac).`,
  "To check the whole zip, open Whitlock, then Settings, then Check an export.",
];

const SHARED_PARTS = [
  "files/            every file, by Vault, with older versions in an 'older versions' folder",
  "space uploads/    files guests uploaded to Spaces",
  "threads/          every thread as a Markdown file",
  "review tables/    every review table as a CSV file, plus its comments",
  "playbook checks/  every check of a file against a playbook",
  "demand letters/   every demand letter as a Markdown file",
  "facts.csv         every fact read from the files, with its quote and page",
  "injury cases.csv  the details of every injury case",
  "request letters/  every records request letter as a text file",
  "records requests.csv   who was asked for which records, and what came back",
  "missing records.csv    what people decided about records that looked missing",
  "matters.csv       the matter's details, one row each",
  "contract dates.csv     key dates and obligations read from signed contracts",
];

const FIRM_PARTS = [
  "playbooks/        every playbook as a Markdown file",
  "audit log.csv     every audit event",
  "firm profile.md   the firm profile and its standard forms",
  "regulation watch.csv   watched topics and the new rules found",
];

function readme(title: string, reach: Reach, withLog: boolean): string {
  const made = `made ${new Date().toISOString()}.`;
  if (!reach) return [`Full export of ${title} from Whitlock, ${made}`, "", ...SHARED_PARTS, ...FIRM_PARTS, ...HASH_NOTE, "", "Each person's memory notes are private to them and are not in this export."].join("\n");
  return [
    `Export of the matter "${title}" from Whitlock, ${made}`,
    "",
    ...SHARED_PARTS,
    ...(withLog ? ["audit log.csv     the audit events that name this matter"] : []),
    ...HASH_NOTE,
    "",
    "This holds what the person who made it can open. Other people's private Vaults and private threads in this matter are left out.",
  ].join("\n");
}

/** Everything in an export that is written fresh, such as threads and tables. */
async function writtenFiles(db: Db, reach: Reach, title: string): Promise<TextFile[]> {
  const admin = reach && (await db.query("SELECT 1 FROM memberships WHERE org_id = NULLIF(current_setting('app.org_id', true), '')::uuid AND user_id = $1 AND role IN ('owner', 'admin')", [reach.userId])).rows.length > 0;
  const withLog = !reach || admin === true;
  const firmOnly = reach
    ? []
    : [...(await playbookFiles(db)), { path: "firm profile.md", text: await firmProfileText(db) }, { path: "regulation watch.csv", text: await watchesCsv(db) }];
  const requests = await requestsToExport(db, reach?.matterId ?? null);
  return [
    ...(await threadFiles(db, reach)),
    ...(await tableFiles(db, reach)),
    ...(await checkFiles(db, reach)),
    ...(await letterFiles(db, reach)),
    ...requestFiles(requests),
    ...firmOnly,
    ...(withLog ? [{ path: "audit log.csv", text: await auditCsv(db, reach?.matterId ?? null) }] : []),
    { path: "facts.csv", text: await factsCsv(db, reach) },
    { path: "injury cases.csv", text: await injuryCsv(db, reach) },
    { path: "missing records.csv", text: await missingCsv(db, reach) },
    { path: "records requests.csv", text: requestsCsv(requests) },
    { path: "matters.csv", text: await mattersCsv(db, reach) },
    { path: "contract dates.csv", text: await datesCsv(db, reach) },
    { path: "README.txt", text: readme(title, reach, withLog) },
  ];
}

const sha256 = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");

/** Build the zip for one export and store it. Runs as the "data-export" job. */
export async function buildExport(orgId: string, exportId: string): Promise<void> {
  const org = (await query<{ name: string }>("SELECT name FROM organizations WHERE id = $1", [orgId]))[0];
  if (!org) return;
  const parts = await withOrg(orgId, async (db) => {
    const row = (await db.query<{ matter_id: string | null; requested_by: string | null }>("SELECT matter_id, requested_by FROM data_exports WHERE id = $1", [exportId])).rows[0];
    // A matter's export shows what one person may open, so it can't be made once that person is gone.
    if (!row || (row.matter_id && !row.requested_by)) return null;
    const reach = row.matter_id && row.requested_by ? { matterId: row.matter_id, userId: row.requested_by } : null;
    if (reach) await requireMatter(db, reach.userId, reach.matterId);
    const title = reach ? await exportTitle(db, reach.matterId) : org.name;
    return { reach, title, files: await exportFiles(db, reach), texts: await writtenFiles(db, reach, title) };
  });
  if (!parts) return;
  const zip = new JSZip();
  const list: string[] = [];
  const add = (path: string, data: Buffer | string) => {
    zip.file(path, data);
    list.push(`${sha256(data)}  ${path}\n`);
  };
  await parts.files.reduce(async (prev, f) => {
    await prev;
    add(f.path, await getFile(f.key));
  }, Promise.resolve());
  parts.texts.forEach((t) => add(t.path, t.text));
  zip.file(HASH_LIST, list.join(""));
  const data = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  const key = `org/${orgId}/exports/${exportId}.zip`;
  await putFile(key, data);
  const what = parts.reach ? parts.title : FULL_EXPORT;
  const requester = await withOrg(orgId, async (db) => {
    const r = await db.query<{ requested_by: string | null }>(
      "UPDATE data_exports SET status = 'ready', storage_key = $2, size_bytes = $3, file_count = $4, expires_at = now() + make_interval(hours => $5), sha256 = $6 WHERE id = $1 RETURNING requested_by",
      [exportId, key, data.length, parts.files.length, EXPORT_HOURS, sha256(data)],
    );
    if (!r.rows[0]) return undefined;
    await audit(db, orgId, r.rows[0].requested_by, "export.ready", what, { exportId, files: parts.files.length, bytes: data.length, sha256: sha256(data), ...(parts.reach && { matterId: parts.reach.matterId }) });
    return r.rows[0].requested_by;
  });
  // The firm (or this export) was deleted while the zip was being built: do not leave the file behind.
  if (requester === undefined) {
    await deleteFile(key);
    return;
  }
  const user = requester ? (await query<{ email: string; name: string }>("SELECT email, name FROM users WHERE id = $1", [requester]))[0] : null;
  if (!user) return;
  const page = parts.reach ? `/matters/${parts.reach.matterId}?view=team` : "/settings#data";
  const link = `${appUrl()}${page}`;
  if (parts.reach) await withOrg(orgId, (db) => notify(db, orgId, [requester!], { kind: "export", title: `Export ready: ${parts.title}`, body: `Download it from the matter within ${EXPORT_HOURS} hours.`, link: page }, appUrl()));
  else
    await sendEmail({
      to: user.email,
      subject: `Your Whitlock export for ${org.name} is ready`,
      text: `Your full export is ready. Download it from Settings within ${EXPORT_HOURS} hours: ${link}`,
      html: `<p>Your full export of ${escapeHtml(org.name)} is ready.</p><p><a href="${escapeHtml(link)}">Download it from Settings</a> within ${EXPORT_HOURS} hours.</p>`,
    });
}

// 64 hex digits, a SHA-256. Matches "e3b0c442…" at full length; rejects shorter text and other letters.
// https://regex101.com/?regex=%5E%5B0-9a-f%5D%7B64%7D%24&flags=g&testString=e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
const SHA256_RE = /^[0-9a-f]{64}$/;

/** The export a zip came from, by the zip's fingerprint. null when the zip was changed or did not come from this firm. */
export async function findExport(orgId: string, hash: string, viewerId: string): Promise<{ what: string; madeAt: Date; by: string; files: number } | null> {
  if (!SHA256_RE.test(hash)) throw new HttpError(BAD_REQUEST, "That isn't a SHA-256 fingerprint.");
  return withOrg(orgId, async (db) => {
    const r = await db.query<{ matter_id: string | null; created_at: Date; by: string | null; file_count: number }>(
      "SELECT e.matter_id, e.created_at, u.name AS by, e.file_count FROM data_exports e LEFT JOIN users u ON u.id = e.requested_by WHERE e.sha256 = $1 LIMIT 1",
      [hash],
    );
    const e = r.rows[0];
    if (!e) return null;
    const what = (await isWalled(db, viewerId, e.matter_id)) ? "A matter you can't see" : await exportTitle(db, e.matter_id);
    return { what, madeAt: e.created_at, by: e.by ?? "a former member", files: e.file_count };
  });
}

export async function exportFailed(orgId: string, exportId: string, message: string): Promise<void> {
  await withOrg(orgId, (db) => db.query("UPDATE data_exports SET status = 'failed', error = $2 WHERE id = $1", [exportId, message.slice(0, ERROR_MAX)]));
}

/** The stored zip for a ready export that has not expired. A matter's export goes only to the person who made it. */
export async function exportFile(orgId: string, exportId: string, matterId: string | null = null, userId: string | null = null): Promise<{ data: Buffer; name: string }> {
  const row = await withOrg(orgId, async (db) => {
    const r = await db.query<{ storage_key: string; expires_at: Date | null; status: string; created_at: Date }>(
      `SELECT storage_key, expires_at, status, created_at FROM data_exports
        WHERE id = $1 AND matter_id IS NOT DISTINCT FROM $2::uuid AND ($2::uuid IS NULL OR requested_by = $3::uuid)`,
      [exportId, matterId, userId],
    );
    return r.rows[0];
  });
  if (!row || row.status !== "ready") throw notFound("Export");
  if (!row.expires_at || row.expires_at.getTime() < Date.now() || !row.storage_key) throw new HttpError(GONE, "This export has expired. Start a new one.");
  return { data: await getFile(row.storage_key), name: `whitlock-export-${row.created_at.toISOString().slice(0, "yyyy-mm-dd".length)}.zip` };
}


/** Remove export files after their 24 hours. */
async function clearOldExports(): Promise<void> {
  // Exports can only be read one firm at a time.
  const firms = await query<{ id: string }>("SELECT id FROM organizations");
  await firms.reduce(async (prev, f) => {
    await prev;
    await logged(`old exports ${f.id}`, () => clearFirmExports(f.id));
  }, Promise.resolve());
}

async function clearFirmExports(orgId: string): Promise<void> {
  const old = await withOrg(orgId, async (db) => (await db.query<{ id: string; storage_key: string }>("SELECT id, storage_key FROM data_exports WHERE storage_key <> '' AND expires_at < now()")).rows);
  await old.reduce(async (prev, e) => {
    await prev;
    await deleteFile(e.storage_key);
    await withOrg(orgId, (db) => db.query("UPDATE data_exports SET storage_key = '' WHERE id = $1", [e.id]));
  }, Promise.resolve());
}

// ---------------------------------------------------------------------------
// Closing the firm
// ---------------------------------------------------------------------------

export type Closing = { deleteAfter: Date; closedBy: string } | null;

export async function closingInfo(orgId: string): Promise<Closing> {
  const r = (await query<{ delete_after: Date | null; closed_by: string | null }>("SELECT delete_after, closed_by FROM organizations WHERE id = $1", [orgId]))[0];
  if (!r?.delete_after) return null;
  const who = r.closed_by ? (await query<{ name: string }>("SELECT name FROM users WHERE id = $1", [r.closed_by]))[0]?.name : "";
  return { deleteAfter: r.delete_after, closedBy: who ?? "" };
}

/** The owner closes the firm. Everything is deleted after 30 days unless the owner undoes it. */
export async function closeFirm(orgId: string, userId: string, typedName: string): Promise<Date> {
  const org = (await query<{ name: string; delete_after: Date | null }>("SELECT name, delete_after FROM organizations WHERE id = $1", [orgId]))[0];
  if (!org) throw notFound("Firm");
  if (typedName.trim() !== org.name.trim()) throw new HttpError(BAD_REQUEST, "Type the firm's name exactly to close it.");
  if (org.delete_after) {
    await tellStripe(orgId);
    return org.delete_after;
  }
  const r = await query<{ delete_after: Date }>(
    "UPDATE organizations SET delete_after = now() + make_interval(days => $2), closed_by = $3, renewal_pending = true WHERE id = $1 RETURNING delete_after",
    [orgId, CLOSE_DAYS, userId],
  );
  await withOrg(orgId, (db) => audit(db, orgId, userId, "firm.closing", org.name, { deleteAfter: r[0].delete_after }));
  await tellStripe(orgId);
  return r[0].delete_after;
}

export async function undoClose(orgId: string, userId: string): Promise<void> {
  await query("UPDATE organizations SET delete_after = NULL, closed_by = NULL, renewal_pending = renewal_pending OR delete_after IS NOT NULL WHERE id = $1", [orgId]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "firm.close_undone", "The firm will not be deleted"));
  await tellStripe(orgId);
}

/** Tell Stripe now whether the plan renews. If that fails, a job keeps trying and the owner sees a note in Settings. */
async function tellStripe(orgId: string): Promise<void> {
  await queueRenewal(orgId);
  await logged("plan renewal", () => syncRenewal(orgId));
}

/** True when Stripe has not been told yet that the firm is closing, or that it is staying. */
export async function renewalPending(orgId: string): Promise<boolean> {
  return Boolean((await query<{ renewal_pending: boolean }>("SELECT renewal_pending FROM organizations WHERE id = $1", [orgId]))[0]?.renewal_pending);
}

/** Delete a closed firm for good: every file in the bucket, every row, and members who belong to no other firm. */
export async function purgeFirm(orgId: string): Promise<void> {
  // Throws when Stripe can't be reached. The firm then stays until the next run, so its plan is never left charging.
  await cancelNow(orgId);
  await logged("delete Nango connections", () => forgetNango(orgId, null));
  const keys = await listFiles(`org/${orgId}/`);
  await keys.reduce(async (prev, k) => {
    await prev;
    await deleteFile(k);
  }, Promise.resolve());
  await withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true), set_config('app.org_id', $1, true)", [orgId]);
    const people = await db.query<{ user_id: string }>("SELECT user_id FROM memberships WHERE org_id = $1", [orgId]);
    await db.query("DELETE FROM jobs WHERE org_id = $1", [orgId]);
    await db.query("DELETE FROM organizations WHERE id = $1", [orgId]);
    await db.query(
      "DELETE FROM users u WHERE u.id = ANY($1::uuid[]) AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = u.id)",
      [people.rows.map((p) => p.user_id)],
    );
  });
}

// ---------------------------------------------------------------------------
// The nightly job
// ---------------------------------------------------------------------------

/** Apply retention rules, delete firms past their 30 days, and remove old export files. */
export async function nightlyCleanup(): Promise<void> {
  const firms = await query<{ id: string }>("SELECT id FROM organizations WHERE retention_days IS NOT NULL AND delete_after IS NULL");
  await firms.reduce(async (prev, f) => {
    await prev;
    await logged(`retention ${f.id}`, () => runRetention(f.id));
  }, Promise.resolve());
  const closing = await query<{ id: string }>("SELECT id FROM organizations WHERE delete_after < now()");
  await closing.reduce(async (prev, f) => {
    await prev;
    await logged(`purge firm ${f.id}`, () => purgeFirm(f.id));
  }, Promise.resolve());
  await clearOldExports();
  const untold = await query<{ id: string }>("SELECT id FROM organizations WHERE renewal_pending");
  await Promise.all(untold.map((f) => logged(`plan renewal ${f.id}`, () => queueRenewal(f.id))));
}

export const NIGHTLY_MS = DAY_MS;
