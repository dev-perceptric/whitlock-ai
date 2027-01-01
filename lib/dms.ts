import "server-only";
import { requireDoc, requireMatter, requireVault } from "./access";
import { audit } from "./audit";
import { accessToken, driverFor, importFiles, isDms, PROVIDER_LABEL, type ConnectionRow, type DmsProvider } from "./connectors";
import { ConnectorError, type RemoteItem, type Saved } from "./connector-http";
import { documentKey } from "./dms-drivers";
import { isUuid, withOrg, type Db } from "./db";
import { BAD_REQUEST, FORBIDDEN, HttpError, notFound, str } from "./errors";
import { canLead } from "./matters";
import { MAX_UPLOAD_BYTES } from "./parse";
import type { Role } from "./roles";
import { getFile } from "./storage";
import { enqueue } from "./jobs";
import { getFirmSettings } from "./orgs";
import { secretsReady } from "./secretbox";
import { uploadVersion } from "./versions";

// iManage and NetDocuments: link a matter to its workspace, bring new files into the matter's
// Vault, and save drafts and redlines back as new versions.

const INPUT_MAX = 500;
/** How deep to walk a workspace's folders, and how many files to look at in one check. */
const MAX_DEPTH = 4;
const MAX_FILES = 500;
const ERROR_MAX = 300;
const TARGETS_MAX = 50;
const HOUR_MS = 3_600_000;

type ConnWithTokens = ConnectionRow & { tokens: string };

export type DmsConnection = { id: string; provider: DmsProvider; account_email: string; status: string };

/** The person's own iManage and NetDocuments connections. */
export async function dmsConnections(db: Db, userId: string): Promise<DmsConnection[]> {
  const r = await db.query<DmsConnection>(
    "SELECT id, provider, account_email, status FROM connections WHERE user_id = $1 AND provider IN ('imanage', 'netdocuments') ORDER BY provider",
    [userId],
  );
  return r.rows;
}

async function ownDmsConnection(db: Db, userId: string, where: { id?: string; provider?: string }): Promise<ConnWithTokens> {
  const r = where.id
    ? await db.query<ConnWithTokens>("SELECT * FROM connections WHERE id = $1 AND user_id = $2", [isUuid(where.id) ? where.id : null, userId])
    : await db.query<ConnWithTokens>("SELECT * FROM connections WHERE provider = $1 AND user_id = $2", [where.provider, userId]);
  const c = r.rows[0];
  if (!c || !isDms(c.provider)) throw new HttpError(BAD_REQUEST, "Connect iManage or NetDocuments in Settings first.");
  if (c.status !== "active") throw new HttpError(BAD_REQUEST, `Your ${PROVIDER_LABEL[c.provider]} sign-in expired. Reconnect it in Settings.`);
  return c;
}

// ---------------------------------------------------------------------------
// Matter workspaces
// ---------------------------------------------------------------------------

export type DmsLink = {
  id: string;
  provider: DmsProvider;
  workspace_id: string;
  workspace_name: string;
  vault_id: string;
  vault_name: string;
  url: string;
  last_checked_at: Date | null;
  last_error: string | null;
  created_by: string | null;
  files: number;
};

export async function dmsLinksFor(db: Db, matterId: string): Promise<DmsLink[]> {
  const r = await db.query<DmsLink>(
    `SELECT l.id, l.provider, l.workspace_id, l.workspace_name, l.vault_id, v.name AS vault_name, l.url, l.last_checked_at, l.last_error, l.created_by,
            (SELECT count(*)::int FROM documents d WHERE d.vault_id = l.vault_id AND d.source_provider = l.provider) AS files
       FROM dms_links l JOIN vaults v ON v.id = l.vault_id WHERE l.matter_id = $1 ORDER BY l.created_at`,
    [matterId],
  );
  return r.rows;
}

/** Where saved files go in a workspace: iManage saves into a folder, so use its first folder. */
async function saveFolder(token: string, conn: ConnWithTokens, workspaceId: string): Promise<string> {
  if (!workspaceId.startsWith("ws:")) return workspaceId;
  const folders = (await driverFor(conn.provider, conn.config).list(token, workspaceId, "")).filter((f) => f.folder);
  const docs = folders.find((f) => f.name.toLowerCase() === "documents") ?? folders[0];
  if (!docs) throw new HttpError(BAD_REQUEST, "This workspace has no folders to save files into.");
  return docs.id;
}

/** Checks a new link: an open matter, edit access to a Vault under it, and the person's own account. */
async function checkLink(db: Db, userId: string, matterId: string, body: Record<string, unknown>): Promise<{ vaultId: string; conn: ConnWithTokens }> {
  const matter = await requireMatter(db, userId, matterId);
  if (matter.status !== "open") throw new HttpError(BAD_REQUEST, "This matter is closed.");
  const vaultId = str(body.vaultId, "Vault", INPUT_MAX);
  await requireVault(db, userId, vaultId, "edit");
  const v = await db.query<{ matter_id: string | null }>("SELECT matter_id FROM vaults WHERE id = $1", [vaultId]);
  if (v.rows[0]?.matter_id !== matterId) throw new HttpError(BAD_REQUEST, "Pick a Vault filed under this matter.");
  return { vaultId, conn: await ownDmsConnection(db, userId, { id: str(body.connectionId, "Account", INPUT_MAX) }) };
}

/** Link a matter to a workspace. */
export async function linkWorkspace(orgId: string, userId: string, matterId: string, body: Record<string, unknown>): Promise<string> {
  const { conn } = await withOrg(orgId, (db) => checkLink(db, userId, matterId, body));
  const workspaceId = str(body.workspaceId, "Workspace", INPUT_MAX);
  if (!workspaceId.startsWith("ws:") && !workspaceId.startsWith("f:")) throw new HttpError(BAD_REQUEST, "Pick a workspace or folder.");
  const workspaceName = str(body.workspaceName ?? "", "Workspace name", INPUT_MAX, false) || workspaceId;
  const token = await accessToken(orgId, conn);
  const folder = await saveFolder(token, conn, workspaceId);
  const id = await withOrg(orgId, async (db) => {
    // Checked again, because asking the other system can take a while.
    const { vaultId } = await checkLink(db, userId, matterId, body);
    const r = await db.query<{ id: string }>(
      `INSERT INTO dms_links (org_id, matter_id, vault_id, connection_id, provider, workspace_id, workspace_name, save_folder_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (org_id, matter_id, provider, workspace_id) DO UPDATE SET vault_id = $3, connection_id = $4, save_folder_id = $8, last_error = NULL
       RETURNING id`,
      [orgId, matterId, vaultId, conn.id, conn.provider, workspaceId, workspaceName, folder, userId],
    );
    await audit(db, orgId, userId, "dms.linked", workspaceName, { matterId, vaultId, provider: conn.provider, workspaceId });
    return r.rows[0].id;
  });
  // Bring the workspace's files in now, then keep checking every hour.
  await enqueue("connector-sync", orgId, { once: true }, { uniqueKey: `sync-now:${orgId}` });
  await enqueue("connector-sync", orgId, {}, { uniqueKey: `sync:${orgId}`, delayMs: HOUR_MS });
  return id;
}

type LinkRow = { id: string; matter_id: string; vault_id: string; connection_id: string | null; provider: DmsProvider; workspace_id: string; workspace_name: string; save_folder_id: string; created_by: string | null };

async function linkFor(db: Db, userId: string, linkId: string): Promise<LinkRow> {
  const r = isUuid(linkId) ? await db.query<LinkRow>("SELECT * FROM dms_links WHERE id = $1", [linkId]) : null;
  const link = r?.rows[0];
  if (!link) throw notFound("Workspace link");
  await requireMatter(db, userId, link.matter_id);
  return link;
}

export async function unlinkWorkspace(db: Db, orgId: string, userId: string, role: Role, linkId: string): Promise<void> {
  const link = await linkFor(db, userId, linkId);
  if (link.created_by !== userId && !(await canLead(db, userId, role, link.matter_id))) throw new HttpError(FORBIDDEN, "Only the person who linked it or a matter lead can remove it.");
  await db.query("DELETE FROM dms_links WHERE id = $1", [linkId]);
  await audit(db, orgId, userId, "dms.unlinked", link.workspace_name, { linkId });
}

/** Every importable file in a workspace, walking its folders a few levels down. */
async function workspaceFiles(list: (folder: string) => Promise<RemoteItem[]>, start: string): Promise<RemoteItem[]> {
  const walk = async (folders: string[], depth: number, found: RemoteItem[]): Promise<RemoteItem[]> => {
    if (!folders.length || depth > MAX_DEPTH || found.length >= MAX_FILES) return found;
    const items = (await Promise.all(folders.map(list))).flat();
    const files = items.filter((i) => !i.folder && i.importable);
    return walk(
      items.filter((i) => i.folder).map((i) => i.id),
      depth + 1,
      [...found, ...files].slice(0, MAX_FILES),
    );
  };
  return walk([start], 0, []);
}

/** Check one workspace: new files there are imported into the matter's Vault. Returns how many. */
export async function syncLink(orgId: string, linkId: string): Promise<number> {
  const ctx = await withOrg(orgId, async (db) => {
    const r = await db.query<LinkRow & { status: string }>(
      "SELECT l.*, m.status FROM dms_links l JOIN matters m ON m.id = l.matter_id WHERE l.id = $1",
      [linkId],
    );
    const link = r.rows[0];
    if (!link || link.status !== "open") return null;
    const c = link.connection_id ? await db.query<ConnWithTokens>("SELECT * FROM connections WHERE id = $1", [link.connection_id]) : null;
    return { link, conn: c?.rows[0] ?? null };
  });
  if (!ctx) return 0;
  const { link, conn } = ctx;
  const record = (error: string | null) =>
    withOrg(orgId, (db) => db.query("UPDATE dms_links SET last_checked_at = now(), last_error = $2 WHERE id = $1", [link.id, error?.slice(0, ERROR_MAX) ?? null]));
  try {
    if (!conn || conn.status !== "active") throw new ConnectorError("The account that linked this workspace is no longer connected. Link it again.");
    const token = await accessToken(orgId, conn);
    const driver = driverFor(conn.provider, conn.config);
    const files = await workspaceFiles((folder) => driver.list(token, folder, ""), link.workspace_id);
    const have = await withOrg(orgId, (db) =>
      db.query<{ source_id: string }>("SELECT source_id FROM documents WHERE vault_id = $1 AND source_provider = $2", [link.vault_id, link.provider]),
    );
    const key = (id: string) => documentKey(link.provider, id);
    const known = new Set(have.rows.map((r) => key(r.source_id)));
    const fresh = files.filter((f) => !known.has(key(f.id))).map((f) => f.id);
    const results = fresh.length ? await importFiles(orgId, conn.user_id, link.vault_id, conn.id, fresh, null) : [];
    const failed = results.find((r) => !r.ok && r.error !== "Already in this Vault.");
    await record(failed ? `${failed.filename}: ${failed.error}` : null);
    return results.filter((r) => r.ok).length;
  } catch (err) {
    await record(err instanceof Error ? err.message : "Check failed.");
    throw err;
  }
}

/** Job step: check every linked workspace in the firm. One bad link does not stop the others. */
export async function syncDmsLinks(orgId: string): Promise<number> {
  if (!secretsReady() || !(await getFirmSettings(orgId)).connectors) return 0;
  const links = await withOrg(orgId, (db) => db.query<{ id: string }>("SELECT id FROM dms_links"));
  const counts = await links.rows.reduce<Promise<number>>(async (prev, l) => (await prev) + (await syncLink(orgId, l.id).catch(() => 0)), Promise.resolve(0));
  return counts;
}

// ---------------------------------------------------------------------------
// Save back
// ---------------------------------------------------------------------------

export type SaveResult = Saved & { provider: DmsProvider; created: boolean };

/**
 * Save a Whitlock file to iManage or NetDocuments. A file that came from there becomes a new version
 * of the same document; any other file in a linked matter's Vault becomes a new document in the workspace.
 * Uses the person's own sign-in, so their permissions there apply.
 */
export async function saveToDms(orgId: string, userId: string, documentId: string): Promise<SaveResult> {
  const plan = await withOrg(orgId, async (db) => {
    const doc = await requireDoc(db, userId, documentId, "edit");
    const src = await db.query<{ source_provider: string | null; source_id: string | null }>("SELECT source_provider, source_id FROM documents WHERE id = $1", [documentId]);
    const from = src.rows[0];
    if (from?.source_provider && isDms(from.source_provider) && from.source_id) {
      const conn = await ownDmsConnection(db, userId, { provider: from.source_provider });
      return { doc, conn, target: { kind: "version" as const, id: from.source_id } };
    }
    const links = await db.query<LinkRow>(
      `SELECT l.* FROM dms_links l JOIN connections c ON c.provider = l.provider AND c.user_id = $2 AND c.status = 'active'
        WHERE l.vault_id = $1 ORDER BY l.created_at LIMIT 1`,
      [doc.vault_id, userId],
    );
    const link = links.rows[0];
    if (!link) throw new HttpError(BAD_REQUEST, "This file did not come from iManage or NetDocuments, and its Vault is not linked to a workspace you can reach.");
    const conn = await ownDmsConnection(db, userId, { provider: link.provider });
    return { doc, conn, target: { kind: "new" as const, id: link.save_folder_id } };
  });
  const { doc, conn, target } = plan;
  const data = await getFile(doc.storage_key);
  const driver = driverFor(conn.provider, conn.config);
  const token = await accessToken(orgId, conn);
  const saved =
    target.kind === "version" ? await driver.saveVersion?.(token, target.id, doc.filename, data) : await driver.saveNew?.(token, target.id, doc.filename, data);
  if (!saved) throw new ConnectorError("This service cannot take files back.");
  const provider = conn.provider as DmsProvider;
  await withOrg(orgId, async (db) => {
    // The new version there is the one we just saved, so the next sync does not bring it back as a change.
    await db.query(
      `UPDATE documents SET source_provider = $2, source_id = COALESCE($3, source_id), source_version = $4, source_label = $5, source_url = COALESCE(NULLIF($6, ''), source_url),
              source_connection_id = $7, source_synced_at = now() WHERE id = $1`,
      [documentId, provider, target.kind === "new" ? saved.id : null, saved.version, saved.label, saved.url, conn.id],
    );
    await audit(db, orgId, userId, "dms.saved", doc.filename, { documentId, provider, label: saved.label, created: target.kind === "new" });
  });
  return { ...saved, provider, created: target.kind === "new" };
}

/** Save the open Word file: it becomes a new Whitlock version, then a new version in iManage or NetDocuments. */
export async function saveFromWord(orgId: string, userId: string, body: Record<string, unknown>): Promise<SaveResult & { whitlockVersion: number }> {
  const documentId = str(body.documentId, "File", INPUT_MAX);
  const raw = typeof body.data === "string" ? body.data : "";
  const data = Buffer.from(raw, "base64");
  if (!data.length) throw new HttpError(BAD_REQUEST, "The Word file was empty.");
  if (data.length > MAX_UPLOAD_BYTES) throw new HttpError(BAD_REQUEST, "File is larger than 25 MB.");
  const filename = await withOrg(orgId, async (db) => (await requireDoc(db, userId, documentId, "edit")).filename);
  const dot = filename.lastIndexOf(".");
  const name = filename.toLowerCase().endsWith(".docx") ? filename : `${dot > 0 ? filename.slice(0, dot) : filename}.docx`;
  const { version } = await uploadVersion(orgId, userId, documentId, new File([new Uint8Array(data)], name));
  return { ...(await saveToDms(orgId, userId, documentId)), whitlockVersion: version };
}

export type WordTarget = { id: string; filename: string; vault: string; label: string | null; provider: DmsProvider | null };

/** Files the person can save from Word: Word files from iManage or NetDocuments, or in a linked matter's Vault. */
export async function wordTargets(db: Db, userId: string, q: string): Promise<WordTarget[]> {
  const like = `%${q.trim().slice(0, INPUT_MAX)}%`;
  const r = await db.query<WordTarget & { vault_id: string }>(
    `SELECT d.id, d.filename, v.name AS vault, d.vault_id, d.source_label AS label,
            CASE WHEN d.source_provider IN ('imanage', 'netdocuments') THEN d.source_provider END AS provider
       FROM documents d JOIN vaults v ON v.id = d.vault_id
      WHERE d.status = 'ready' AND d.filename ILIKE $1 AND lower(d.filename) LIKE '%.docx'
        AND (d.source_provider IN ('imanage', 'netdocuments') OR EXISTS (SELECT 1 FROM dms_links l WHERE l.vault_id = d.vault_id))
      ORDER BY d.created_at DESC LIMIT $2`,
    [like, TARGETS_MAX],
  );
  const editable = await Promise.all(r.rows.map(async (t) => ((await canEdit(db, userId, t.vault_id)) ? t : null)));
  return editable.filter((t): t is WordTarget & { vault_id: string } => t !== null).map(({ vault_id: _v, ...t }) => t);
}

async function canEdit(db: Db, userId: string, vaultId: string): Promise<boolean> {
  try {
    return (await requireVault(db, userId, vaultId, "edit")).edit;
  } catch {
    return false;
  }
}
