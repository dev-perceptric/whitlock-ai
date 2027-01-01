import "server-only";
import { withOrg } from "./db";
import { audit } from "./audit";
import { requireVault } from "./access";
import { BAD_REQUEST, HttpError } from "./errors";
import { detectType, MAX_UPLOAD_BYTES } from "./parse";
import { ingestFile } from "./vaults";
import { uploadVersion } from "./versions";
import { allowedApps, appOf, NangoError, nangoOn, proxy, proxyJson, requireAllowed, requireNango, type NangoConnection } from "./nango";
import { allPages } from "./connector-http";
import { getFirmSettings } from "./orgs";
import { ALREADY_HERE, type ImportResult, type RemoteItem, type RemoteList } from "./connectors";

// Box, Dropbox and personal OneDrive through Nango's proxy: browse, import into a Vault, and hourly sync.
// The import and version code is the same as for Google Drive and Microsoft 365.

type Conn = Pick<NangoConnection, "nango_id" | "app">;
type Meta = { name: string; version: string; url: string; gone: boolean };
type FileDriver = {
  list: (c: Conn, folder: string, q: string) => Promise<RemoteList>;
  meta: (c: Conn, id: string) => Promise<Meta>;
  download: (c: Conn, id: string) => Promise<Buffer>;
};

const LIST_LIMIT = 200;
const ERROR_MAX = 300;
const NOT_FOUND = 404;
const CONFLICT = 409;
const REMOVED = 410;
/** Answers that mean the file is gone (Dropbox says 409 for a missing path). */
const GONE = [NOT_FOUND, CONFLICT, REMOVED];

const item = (id: string, name: string, folder: boolean, size: number, modified: string): RemoteItem => ({
  id,
  name,
  folder,
  size,
  modified,
  importable: !folder && Boolean(detectType(name)),
});

async function bytes(res: Response, label: string): Promise<Buffer> {
  if (!res.ok) throw new NangoError(`${label} answered ${res.status}: ${(await res.text()).slice(0, ERROR_MAX)}`);
  return Buffer.from(await res.arrayBuffer());
}

// --- Dropbox ---------------------------------------------------------------

type DbxEntry = { ".tag": string; id: string; name: string; size?: number; server_modified?: string; rev?: string; path_display?: string };
type DbxPage = { entries?: DbxEntry[]; matches?: { metadata: { metadata: DbxEntry } }[]; has_more?: boolean; cursor?: string };

const dropbox: FileDriver = {
  list: async (c, folder, q) => {
    const first = q ? { query: q, options: { max_results: LIST_LIMIT } } : { path: folder, limit: LIST_LIMIT };
    const start = q ? "2/files/search_v2" : "2/files/list_folder";
    const more = q ? "2/files/search/continue_v2" : "2/files/list_folder/continue";
    return allPages<string>(async (cursor) => {
      const r = await proxyJson<DbxPage>(c, cursor ? more : start, { method: "POST", body: cursor ? { cursor } : first });
      const entries = r.entries ?? (r.matches ?? []).map((m) => m.metadata.metadata);
      return {
        items: entries.map((e) => item(e.id, e.name, e[".tag"] === "folder", e.size ?? 0, e.server_modified ?? "")),
        next: (r.has_more && r.cursor) || null,
      };
    });
  },
  meta: async (c, id) => {
    const res = await proxy(c, "2/files/get_metadata", { method: "POST", body: { path: id } });
    if (GONE.includes(res.status)) return { name: "", version: "", url: "", gone: true };
    if (!res.ok) throw new NangoError(`Dropbox answered ${res.status}.`);
    const e = (await res.json()) as DbxEntry;
    return { name: e.name, version: e.rev ?? "", url: `https://www.dropbox.com/home${e.path_display ?? ""}`, gone: e[".tag"] === "deleted" };
  },
  download: async (c, id) =>
    bytes(await proxy(c, "2/files/download", { method: "POST", baseUrl: "https://content.dropboxapi.com", headers: { "Dropbox-API-Arg": JSON.stringify({ path: id }) } }), "Dropbox"),
};

// --- Box -------------------------------------------------------------------

type BoxEntry = { type: string; id: string; name: string; size?: number; modified_at?: string; sha1?: string; etag?: string; item_status?: string };
const BOX_ROOT = "0";
const BOX_FIELDS = "id,type,name,size,modified_at";

const box: FileDriver = {
  list: async (c, folder, q) => {
    const path = q ? "2.0/search" : `2.0/folders/${encodeURIComponent(folder || BOX_ROOT)}/items`;
    return allPages<number>(async (offset = 0) => {
      const params = new URLSearchParams({ ...(q ? { query: q } : {}), limit: String(LIST_LIMIT), offset: String(offset), fields: BOX_FIELDS });
      const r = await proxyJson<{ entries: BoxEntry[]; total_count?: number }>(c, `${path}?${params}`);
      return {
        items: r.entries.filter((e) => e.type !== "web_link").map((e) => item(e.id, e.name, e.type === "folder", e.size ?? 0, e.modified_at ?? "")),
        next: offset + LIST_LIMIT < (r.total_count ?? 0) ? offset + LIST_LIMIT : null,
      };
    });
  },
  meta: async (c, id) => {
    const res = await proxy(c, `2.0/files/${encodeURIComponent(id)}?fields=name,sha1,etag,item_status`);
    if (GONE.includes(res.status)) return { name: "", version: "", url: "", gone: true };
    if (!res.ok) throw new NangoError(`Box answered ${res.status}.`);
    const e = (await res.json()) as BoxEntry;
    return { name: e.name, version: e.sha1 ?? e.etag ?? "", url: `https://app.box.com/file/${encodeURIComponent(id)}`, gone: (e.item_status ?? "active") !== "active" };
  },
  download: async (c, id) => bytes(await proxy(c, `2.0/files/${encodeURIComponent(id)}/content`), "Box"),
};

// --- OneDrive (personal) ---------------------------------------------------

type GraphEntry = { id: string; name: string; size?: number; lastModifiedDateTime?: string; folder?: unknown; cTag?: string; eTag?: string; webUrl?: string; deleted?: unknown };

// Doubles each single quote for an OData string. Matches the "'" in "O'Neil"; nothing in "Smith".
// https://regex101.com/?regex=%27&testString=O%27Neil
const odataQuote = (q: string) => q.replace(/'/g, "''");

const onedrive: FileDriver = {
  list: async (c, folder, q) => {
    const path = q
      ? `v1.0/me/drive/root/search(q='${encodeURIComponent(odataQuote(q))}')?$top=${LIST_LIMIT}`
      : `v1.0/me/drive/${folder ? `items/${encodeURIComponent(folder)}` : "root"}/children?$top=${LIST_LIMIT}`;
    return allPages<string>(async (next = path) => {
      const r = await proxyJson<{ value: GraphEntry[]; "@odata.nextLink"?: string }>(c, next);
      const link = r["@odata.nextLink"] ? new URL(r["@odata.nextLink"]) : null;
      return {
        items: r.value.map((e) => item(e.id, e.name, Boolean(e.folder), e.size ?? 0, e.lastModifiedDateTime ?? "")),
        // The proxy wants the path alone, without the first slash.
        next: link ? `${link.pathname}${link.search}`.slice(1) : null,
      };
    });
  },
  meta: async (c, id) => {
    const res = await proxy(c, `v1.0/me/drive/items/${encodeURIComponent(id)}?$select=id,name,cTag,eTag,webUrl,deleted`);
    if (GONE.includes(res.status)) return { name: "", version: "", url: "", gone: true };
    if (!res.ok) throw new NangoError(`OneDrive answered ${res.status}.`);
    const e = (await res.json()) as GraphEntry;
    return { name: e.name, version: e.cTag ?? e.eTag ?? "", url: e.webUrl ?? "", gone: Boolean(e.deleted) };
  },
  download: async (c, id) => bytes(await proxy(c, `v1.0/me/drive/items/${encodeURIComponent(id)}/content`), "OneDrive"),
};

const DRIVERS: Record<string, FileDriver> = { dropbox, box, "one-drive-personal": onedrive };

function driverFor(app: string): FileDriver {
  const d = DRIVERS[app];
  if (!d) throw new HttpError(BAD_REQUEST, `${appOf(app)?.label ?? app} has no files to import.`);
  return d;
}

// ---------------------------------------------------------------------------
// Browse, import and sync
// ---------------------------------------------------------------------------

/** The person's connection, when the firm still allows its app. */
async function allowedConn(orgId: string, userId: string, id: string): Promise<NangoConnection> {
  const conn = await withOrg(orgId, (db) => requireNango(db, userId, id));
  await requireAllowed(orgId, conn.app);
  return conn;
}

export async function browseApp(orgId: string, userId: string, id: string, folder: string, q: string): Promise<RemoteList> {
  const conn = await allowedConn(orgId, userId, id);
  return driverFor(conn.app).list(conn, folder, q);
}

async function fetchFile(conn: Conn, id: string) {
  const d = driverFor(conn.app);
  const meta = await d.meta(conn, id);
  if (meta.gone) throw new NangoError("This file was deleted.");
  if (!detectType(meta.name)) throw new NangoError("Unsupported file type. Use PDF, DOCX, XLSX, PPTX, TXT, MD or EML.");
  const data = await d.download(conn, id);
  if (data.length > MAX_UPLOAD_BYTES) throw new NangoError("File is larger than 25 MB.");
  return { meta, data };
}

type Existing = { id: string; filename: string; source_id: string; source_nango_id: string | null };

/** Import picked files into a Vault. Each keeps its source id so sync can bring in new versions. */
export async function importFromApp(orgId: string, userId: string, vaultId: string, id: string, ids: string[], folderId: string | null): Promise<ImportResult[]> {
  const conn = await allowedConn(orgId, userId, id);
  const have = await withOrg(orgId, async (db) => {
    await requireVault(db, userId, vaultId, "edit");
    const existing = await db.query<Existing>("SELECT id, filename, source_id, source_nango_id FROM documents WHERE vault_id = $1 AND source_provider = $2 AND source_id = ANY($3)", [vaultId, conn.app, ids]);
    return new Map(existing.rows.map((r) => [r.source_id, r]));
  });
  /** A file whose connection was removed: check this one can read it, then let it sync again. */
  const relink = async (old: Existing): Promise<ImportResult> => {
    if ((await driverFor(conn.app).meta(conn, old.source_id)).gone) throw new NangoError("This file was deleted.");
    await withOrg(orgId, (db) => db.query("UPDATE documents SET source_nango_id = $2, source_account = $3 WHERE id = $1", [old.id, conn.id, userId]));
    return { id: old.source_id, filename: old.filename, ok: true, documentId: old.id };
  };
  const one = async (fileId: string): Promise<ImportResult> => {
    const old = have.get(fileId);
    if (old?.source_nango_id) return { id: fileId, filename: old.filename, ok: false, error: ALREADY_HERE };
    try {
      if (old) return await relink(old);
      const { meta, data } = await fetchFile(conn, fileId);
      const result = await ingestFile(orgId, userId, vaultId, new File([new Uint8Array(data)], meta.name), folderId);
      if (result.documentId) {
        await withOrg(orgId, (db) =>
          db.query(
            `UPDATE documents SET source_provider = $2, source_id = $3, source_version = $4, source_url = $5, source_nango_id = $6, source_account = $7, source_synced_at = now() WHERE id = $1`,
            [result.documentId, conn.app, fileId, meta.version, meta.url, conn.id, userId],
          ),
        );
      }
      return { id: fileId, filename: result.filename, ok: result.ok, error: result.error, documentId: result.documentId };
    } catch (err) {
      return { id: fileId, filename: fileId, ok: false, error: err instanceof Error ? err.message : "Import failed." };
    }
  };
  // One at a time, to stay inside the apps' rate limits.
  const results = await ids.reduce<Promise<ImportResult[]>>(async (prev, fileId) => [...(await prev), await one(fileId)], Promise.resolve([]));
  await withOrg(orgId, (db) => audit(db, orgId, userId, "app.imported", appOf(conn.app)?.label ?? conn.app, { vaultId, files: results.filter((r) => r.ok).length }));
  return results;
}

type Linked = { id: string; source_id: string; source_version: string | null };

async function syncOne(orgId: string, conn: NangoConnection): Promise<number> {
  const docs = await withOrg(orgId, (db) => db.query<Linked>("SELECT id, source_id, source_version FROM documents WHERE source_nango_id = $1 AND status = 'ready'", [conn.id]));
  if (!docs.rows.length) return 0;
  const d = driverFor(conn.app);
  const counts = await docs.rows.reduce<Promise<{ changed: number; errors: string[] }>>(async (prev, doc) => {
    const acc = await prev;
    try {
      const meta = await d.meta(conn, doc.source_id);
      if (meta.gone || meta.version === doc.source_version) return acc;
      const { data } = await fetchFile(conn, doc.source_id);
      await uploadVersion(orgId, conn.user_id, doc.id, new File([new Uint8Array(data)], meta.name));
      await withOrg(orgId, (db) => db.query("UPDATE documents SET source_version = $2, source_url = $3, source_synced_at = now() WHERE id = $1", [doc.id, meta.version, meta.url]));
      return { ...acc, changed: acc.changed + 1 };
    } catch (err) {
      return { ...acc, errors: [...acc.errors, err instanceof Error ? err.message : "Sync failed."] };
    }
  }, Promise.resolve({ changed: 0, errors: [] }));
  await withOrg(orgId, (db) => db.query("UPDATE nango_connections SET last_sync_at = now(), last_error = $2 WHERE id = $1", [conn.id, counts.errors[0]?.slice(0, ERROR_MAX) ?? null]));
  return counts.changed;
}

/** Job: check every file app connection in the firm for new versions. One bad connection does not stop the others. */
export async function syncApps(orgId: string): Promise<number> {
  if (!nangoOn() || !(await getFirmSettings(orgId)).connectors) return 0;
  const allowed = await allowedApps(orgId);
  const conns = await withOrg(orgId, async (db) =>
    (
      await db.query<NangoConnection>(
        "SELECT id, user_id, app, nango_id, status, last_error, last_sync_at, 0 AS files FROM nango_connections WHERE status = 'active' AND app = ANY($1)",
        [Object.keys(DRIVERS).filter((k) => allowed.includes(k))],
      )
    ).rows,
  );
  const changed = await Promise.all(conns.map((c) => syncOne(orgId, c)));
  return changed.reduce((a, b) => a + b, 0);
}

/** Sync one connection now, for the Sync button. */
export async function syncAppNow(orgId: string, userId: string, id: string): Promise<number> {
  return syncOne(orgId, await allowedConn(orgId, userId, id));
}
