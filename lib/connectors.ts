import "server-only";
import { outbound } from "./outbound";
import { getFirmSettings, requireSwitch } from "./orgs";
import { notify } from "./notifications";
import crypto from "node:crypto";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { requireVault, visibleVaultSql } from "./access";
import { BAD_REQUEST, HttpError, notFound } from "./errors";
import { detectType, MAX_UPLOAD_BYTES } from "./parse";
import { ingestFile } from "./vaults";
import { uploadVersion } from "./versions";
import { open, seal, secretsReady } from "./secretbox";
import {
  allPages,
  asList,
  call,
  ConnectorError,
  env,
  ERROR_MAX,
  getJson,
  redirectUri,
  SignInRefused,
  tokenCall,
  toTokens,
  type ConnConfig,
  type Driver,
  type RemoteItem,
  type RemoteList,
  type RemoteMeta,
  type Tokens,
} from "./connector-http";
import { documentKey, imanageDriver, netdocsDriver } from "./dms-drivers";

export { ConnectorError, redirectUri, type RemoteItem, type RemoteList };

export type Provider = "google" | "microsoft" | "imanage" | "netdocuments";
export const PROVIDERS: readonly Provider[] = ["google", "microsoft", "imanage", "netdocuments"];
/** The document management systems: they can take files back as new versions. */
export type DmsProvider = "imanage" | "netdocuments";
export const isDms = (p: string): p is DmsProvider => p === "imanage" || p === "netdocuments";

export const PROVIDER_LABEL: Record<Provider, string> = {
  google: "Google Drive",
  microsoft: "Microsoft 365 (OneDrive and SharePoint)",
  imanage: "iManage Work",
  netdocuments: "NetDocuments",
};

/** Refresh an access token this long before it runs out. */
const REFRESH_EARLY_MS = 120_000;
const VERIFIER_BYTES = 32;
const LIST_LIMIT = 200;

const GOOGLE_DOC = "application/vnd.google-apps.document";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const googleAuthUrl = () => env("GOOGLE_AUTH_URL", "https://accounts.google.com/o/oauth2/v2/auth");
export const googleTokenUrl = () => env("GOOGLE_TOKEN_URL", "https://oauth2.googleapis.com/token");
export const googleApi = () => env("GOOGLE_API_URL", "https://www.googleapis.com");
export const msLogin = () => `${env("MS_LOGIN_URL", "https://login.microsoftonline.com")}/${env("MS_TENANT", "common")}/oauth2/v2.0`;
export const msGraph = () => env("MS_GRAPH_URL", "https://graph.microsoft.com/v1.0");

const GOOGLE_SCOPES = "openid email profile https://www.googleapis.com/auth/drive.file";
const MS_SCOPES = "offline_access openid email profile User.Read Files.Read.All Sites.Read.All Mail.Read";

const CONFIGURED: Record<Provider, () => boolean> = {
  google: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  microsoft: () => Boolean(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET),
  imanage: () => Boolean(process.env.IMANAGE_CLIENT_ID && process.env.IMANAGE_CLIENT_SECRET),
  netdocuments: () => Boolean(process.env.NETDOCS_CLIENT_ID && process.env.NETDOCS_CLIENT_SECRET),
};

export function isConfigured(provider: Provider): boolean {
  return secretsReady() && CONFIGURED[provider]();
}

export function isProvider(value: unknown): value is Provider {
  return typeof value === "string" && (PROVIDERS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------

type DriveFile = { id: string; name: string; mimeType: string; version?: string; modifiedTime?: string; trashed?: boolean; webViewLink?: string; size?: string };

const google: Driver = {
  authUrl: (state, challenge) =>
    `${googleAuthUrl()}?${new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      redirect_uri: redirectUri("google"),
      response_type: "code",
      scope: GOOGLE_SCOPES,
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    })}`,
  tokenUrl: googleTokenUrl,
  client: () => ({ client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "" }),
  account: async (token) => {
    const me = await getJson<{ email?: string; name?: string }>(`${googleApi()}/oauth2/v3/userinfo`, token);
    return { email: me.email ?? "", name: me.name ?? "" };
  },
  // With the drive.file scope Whitlock sees only files the user picks in the Google Picker,
  // so there is nothing to browse here: the Picker runs in the browser.
  list: async () => [],
  meta: async (token, id) => {
    const f = await getJson<DriveFile>(
      `${googleApi()}/drive/v3/files/${encodeURIComponent(id)}?fields=id,name,mimeType,version,modifiedTime,trashed,webViewLink,size&supportsAllDrives=true`,
      token,
    );
    const doc = f.mimeType === GOOGLE_DOC;
    return {
      name: doc ? `${f.name}.docx` : f.name,
      version: f.version ?? f.modifiedTime ?? "",
      url: f.webViewLink ?? "",
      gone: Boolean(f.trashed),
      exportAs: doc ? DOCX : null,
    };
  },
  download: async (token, id, meta) => {
    const base = `${googleApi()}/drive/v3/files/${encodeURIComponent(id)}`;
    const url = meta.exportAs ? `${base}/export?mimeType=${encodeURIComponent(meta.exportAs)}` : `${base}?alt=media&supportsAllDrives=true`;
    return Buffer.from(await (await call(url, token)).arrayBuffer());
  },
};

type GraphItem = {
  id: string;
  name: string;
  size?: number;
  lastModifiedDateTime?: string;
  folder?: unknown;
  file?: unknown;
  cTag?: string;
  eTag?: string;
  webUrl?: string;
  deleted?: unknown;
  parentReference?: { driveId?: string };
  remoteItem?: { id: string; parentReference?: { driveId?: string }; folder?: unknown };
};
type GraphSite = { id: string; displayName?: string; name?: string; lastModifiedDateTime?: string };

/** A Graph file id: "<driveId>/<itemId>". Matches "b!abc/01XYZ"; rejects "01XYZ". */
function splitGraphId(id: string): { drive: string; item: string } {
  const [drive, item] = id.split("/");
  if (!drive || !item) throw new HttpError(BAD_REQUEST, "Bad file id.");
  return { drive: encodeURIComponent(drive), item: encodeURIComponent(item) };
}

function graphItem(x: GraphItem): RemoteItem {
  const target = x.remoteItem ?? x;
  const drive = target.parentReference?.driveId ?? x.parentReference?.driveId ?? "";
  const folder = Boolean(x.folder ?? x.remoteItem?.folder);
  return {
    id: `${drive}/${target.id}`,
    name: x.name,
    folder,
    size: x.size ?? 0,
    modified: x.lastModifiedDateTime ?? "",
    importable: !folder && Boolean(detectType(x.name)),
  };
}

type GraphPage<T> = { value: T[]; "@odata.nextLink"?: string };

/** Every page of a Graph list. The next address must be Graph's own, because the token goes with it. */
function graphAll<T>(token: string, path: string, toItem: (x: T) => RemoteItem): Promise<RemoteList> {
  return allPages<string>(async (next) => {
    const r = await getJson<GraphPage<T>>(next ?? `${msGraph()}${path}`, token);
    const link = r["@odata.nextLink"];
    if (link && !link.startsWith(`${msGraph()}/`)) throw new ConnectorError("Microsoft 365 gave a next page at an unknown address.");
    return { items: r.value.map(toItem), next: link ?? null };
  });
}

const graphFolder = (token: string, path: string) => graphAll<GraphItem>(token, `${path}?$top=${LIST_LIMIT}`, graphItem);
const folderRow = (id: string, name: string, modified = ""): RemoteItem => ({ id, name, folder: true, size: 0, modified, importable: false });

const VIRTUAL_ROOT: RemoteItem[] = [
  { id: "shared", name: "Shared with me", folder: true, size: 0, modified: "", importable: false },
  { id: "sites", name: "SharePoint sites", folder: true, size: 0, modified: "", importable: false },
];

const GRAPH_LISTS: Record<string, (token: string) => Promise<RemoteList>> = {
  "": async (token) => {
    const mine = await graphFolder(token, "/me/drive/root/children");
    return asList([...VIRTUAL_ROOT, ...mine], mine.more);
  },
  shared: (token) => graphFolder(token, "/me/drive/sharedWithMe"),
  sites: (token) =>
    graphAll<GraphSite>(token, `/sites?search=*&$top=${LIST_LIMIT}`, (s) => folderRow(`site:${s.id}`, s.displayName || s.name || "Site", s.lastModifiedDateTime)),
};

/** A site's document libraries. With only one, open it straight away. */
async function siteLibraries(token: string, site: string): Promise<RemoteList> {
  const libraries = await graphAll<GraphSite>(token, `/sites/${encodeURIComponent(site)}/drives?$top=${LIST_LIMIT}`, (d) =>
    folderRow(`drive:${d.id}`, d.name || "Documents", d.lastModifiedDateTime),
  );
  return libraries.length === 1 ? libraryRoot(token, libraries[0].id) : libraries;
}

const libraryRoot = (token: string, folder: string) => graphFolder(token, `/drives/${encodeURIComponent(folder.slice("drive:".length))}/root/children`);

// Doubles each single quote for an OData string. Matches the "'" in "O'Neil"; nothing in "Smith".
// https://regex101.com/?regex=%27&testString=O%27Neil
const odataQuote = (q: string) => q.replace(/'/g, "''");

const microsoft: Driver = {
  authUrl: (state, challenge) =>
    `${msLogin()}/authorize?${new URLSearchParams({
      client_id: process.env.MS_CLIENT_ID ?? "",
      redirect_uri: redirectUri("microsoft"),
      response_type: "code",
      response_mode: "query",
      scope: MS_SCOPES,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    })}`,
  tokenUrl: () => `${msLogin()}/token`,
  client: () => ({ client_id: process.env.MS_CLIENT_ID ?? "", client_secret: process.env.MS_CLIENT_SECRET ?? "" }),
  account: async (token) => {
    const me = await getJson<{ mail?: string; userPrincipalName?: string; displayName?: string }>(`${msGraph()}/me`, token);
    return { email: me.mail ?? me.userPrincipalName ?? "", name: me.displayName ?? "" };
  },
  list: async (token, folder, q) => {
    if (q) return graphFolder(token, `/me/drive/root/search(q='${encodeURIComponent(odataQuote(q))}')`);
    if (GRAPH_LISTS[folder]) return GRAPH_LISTS[folder](token);
    if (folder.startsWith("site:")) return siteLibraries(token, folder.slice("site:".length));
    if (folder.startsWith("drive:")) return libraryRoot(token, folder);
    const { drive, item } = splitGraphId(folder);
    return graphFolder(token, `/drives/${drive}/items/${item}/children`);
  },
  meta: async (token, id) => {
    const { drive, item } = splitGraphId(id);
    const x = await getJson<GraphItem>(`${msGraph()}/drives/${drive}/items/${item}?$select=id,name,cTag,eTag,webUrl,size,file,folder,deleted`, token);
    return { name: x.name, version: x.cTag ?? x.eTag ?? "", url: x.webUrl ?? "", gone: Boolean(x.deleted), exportAs: null };
  },
  download: async (token, id) => {
    const { drive, item } = splitGraphId(id);
    return Buffer.from(await (await call(`${msGraph()}/drives/${drive}/items/${item}/content`, token)).arrayBuffer());
  },
};

/** The driver for a provider. iManage needs the customer and library saved with the connection. */
export function driverFor(provider: Provider, config: ConnConfig = {}): Driver {
  if (provider === "imanage") return imanageDriver(config);
  if (provider === "netdocuments") return netdocsDriver();
  return provider === "google" ? google : microsoft;
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

/** Start a sign-in: returns the provider's URL and the secrets to keep in a cookie until it comes back. */
export function startAuth(provider: Provider): { url: string; state: string; verifier: string } {
  const state = crypto.randomBytes(VERIFIER_BYTES).toString("base64url");
  const verifier = crypto.randomBytes(VERIFIER_BYTES).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { url: driverFor(provider).authUrl(state, challenge), state, verifier };
}

/** Finish a sign-in: trade the code for tokens and save the connection (one per person per provider). */
export async function finishAuth(orgId: string, userId: string, provider: Provider, code: string, verifier: string): Promise<string> {
  await requireSwitch(orgId, "connectors");
  const d = driverFor(provider);
  const reply = await tokenCall(d, { grant_type: "authorization_code", code, redirect_uri: redirectUri(provider), code_verifier: verifier });
  const tokens = toTokens(reply);
  const who = await d.account(tokens.access_token);
  return withOrg(orgId, async (db) => {
    const r = await db.query<{ id: string }>(
      `INSERT INTO connections (org_id, user_id, provider, account_email, account_name, tokens, config) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (org_id, user_id, provider) DO UPDATE SET account_email = EXCLUDED.account_email, account_name = EXCLUDED.account_name,
         tokens = EXCLUDED.tokens, config = EXCLUDED.config, status = 'active', last_error = NULL, mail_error = NULL
       RETURNING id`,
      [orgId, userId, provider, who.email, who.name, seal(tokens), JSON.stringify(who.config ?? {})],
    );
    // Files brought in with this account before it was disconnected start syncing again.
    if (who.email) {
      await db.query(
        `UPDATE documents d SET source_connection_id = $1 FROM vaults v
          WHERE v.id = d.vault_id AND d.source_connection_id IS NULL AND d.source_provider = $2 AND d.source_account = $3 AND ${visibleVaultSql("v", "$4")}`,
        [r.rows[0].id, provider, who.email, userId],
      );
    }
    await audit(db, orgId, userId, "connector.connected", PROVIDER_LABEL[provider], { connectionId: r.rows[0].id, account: who.email });
    return r.rows[0].id;
  });
}

export type ConnectionRow = {
  id: string;
  user_id: string;
  provider: Provider;
  account_email: string;
  account_name: string;
  status: string;
  last_error: string | null;
  last_sync_at: Date | null;
  config: ConnConfig;
};
const CONN_COLUMNS = "id, user_id, provider, account_email, account_name, status, last_error, last_sync_at, config, tokens";

export async function listConnections(db: Db, userId: string): Promise<(ConnectionRow & { files: number })[]> {
  const r = await db.query<ConnectionRow & { files: number }>(
    `SELECT c.id, c.user_id, c.provider, c.account_email, c.account_name, c.status, c.last_error, c.last_sync_at, c.config,
            (SELECT count(*)::int FROM documents d WHERE d.source_connection_id = c.id) AS files
       FROM connections c WHERE c.user_id = $1 ORDER BY c.provider`,
    [userId],
  );
  return r.rows;
}

/** The user's own connection. Other people's connections are a 404. */
export async function requireConnection(db: Db, userId: string, connectionId: string): Promise<ConnectionRow & { tokens: string }> {
  const r = isUuid(connectionId)
    ? await db.query<ConnectionRow & { tokens: string }>(
        `SELECT ${CONN_COLUMNS} FROM connections WHERE id = $1 AND user_id = $2`,
        [connectionId, userId],
      )
    : null;
  if (!r?.rows.length) throw notFound("Connection");
  return r.rows[0];
}

type TokenConn = { id: string; provider: Provider; tokens: string; config?: ConnConfig };

/** The saved tokens, or null when they were sealed with another CONNECTOR_KEY. */
function openTokens(sealed: string): Tokens | null {
  try {
    return open<Tokens>(sealed);
  } catch {
    return null;
  }
}

/** Mark a connection whose sign-in is over and tell its owner once. Returns the newer tokens instead if another run just refreshed them. */
async function signInOver(orgId: string, conn: TokenConn): Promise<string> {
  const label = PROVIDER_LABEL[conn.provider];
  const message = `Sign-in to ${label} expired. Connect it again.`;
  const newer = await withOrg(orgId, async (db) => {
    const r = await db.query<{ tokens: string; status: string; user_id: string }>("SELECT tokens, status, user_id FROM connections WHERE id = $1 FOR UPDATE", [conn.id]);
    const now = r.rows[0];
    if (now && now.tokens !== conn.tokens) return now.tokens;
    if (now?.status !== "active") return null;
    await db.query("UPDATE connections SET status = 'error', last_error = $2 WHERE id = $1", [conn.id, message]);
    const body = "Syncing has stopped. Open Settings to connect it again.";
    await notify(db, orgId, [now.user_id], { kind: "app_broken", title: message, body, link: "/settings#connections" }, process.env.APP_URL ?? "");
    return null;
  });
  if (newer) return newer;
  throw new ConnectorError(message);
}

/**
 * A working access token, refreshed if it is about to run out. Only a refusal from the sign-in service ends the
 * connection; when the service is slow or down the connection stays and the next run tries again.
 */
export async function accessToken(orgId: string, conn: TokenConn): Promise<string> {
  const tokens = openTokens(conn.tokens);
  if (tokens && tokens.expires_at - REFRESH_EARLY_MS > Date.now()) return tokens.access_token;
  const d = driverFor(conn.provider, conn.config);
  try {
    if (!tokens?.refresh_token) throw new SignInRefused("No refresh token.");
    const next = toTokens(await tokenCall(d, { grant_type: "refresh_token", refresh_token: tokens.refresh_token }), tokens);
    await withOrg(orgId, (db) => db.query("UPDATE connections SET tokens = $2, status = 'active', last_error = NULL WHERE id = $1", [conn.id, seal(next)]));
    return next.access_token;
  } catch (err) {
    if (!(err instanceof SignInRefused)) {
      console.error(`[connectors] ${conn.provider} refresh: ${(err as Error).message}`);
      throw new ConnectorError(`${PROVIDER_LABEL[conn.provider]} didn't answer. Please try again in a few minutes.`);
    }
    return accessToken(orgId, { ...conn, tokens: await signInOver(orgId, conn) });
  }
}

/** Disconnect: the tokens are deleted. Imported files stay, but stop syncing. */
export async function disconnect(orgId: string, userId: string, connectionId: string): Promise<void> {
  const conn = await withOrg(orgId, async (db) => {
    const c = await requireConnection(db, userId, connectionId);
    await db.query("DELETE FROM connections WHERE id = $1", [c.id]);
    await audit(db, orgId, userId, "connector.disconnected", PROVIDER_LABEL[c.provider], { connectionId: c.id, account: c.account_email });
    return c;
  });
  if (conn.provider === "google") {
    // Best effort: also tell Google to drop the grant.
    const token = openTokens(conn.tokens);
    if (token) await outbound(`${env("GOOGLE_REVOKE_URL", "https://oauth2.googleapis.com/revoke")}?token=${encodeURIComponent(token.refresh_token ?? token.access_token)}`, { method: "POST" }).catch(() => null);
  }
}

// ---------------------------------------------------------------------------
// Browse, import and sync
// ---------------------------------------------------------------------------

export async function browse(orgId: string, userId: string, connectionId: string, folder: string, q: string): Promise<RemoteList> {
  await requireSwitch(orgId, "connectors");
  const conn = await withOrg(orgId, (db) => requireConnection(db, userId, connectionId));
  return driverFor(conn.provider, conn.config).list(await accessToken(orgId, conn), folder, q);
}

/** A short-lived access token for the Google Picker in the user's own browser. */
export async function pickerToken(orgId: string, userId: string, connectionId: string): Promise<string> {
  const conn = await withOrg(orgId, (db) => requireConnection(db, userId, connectionId));
  if (conn.provider !== "google") throw new HttpError(BAD_REQUEST, "The file picker is for Google Drive.");
  return accessToken(orgId, conn);
}

export const ALREADY_HERE = "Already in this Vault.";
export type ImportResult = { id: string; filename: string; ok: boolean; error?: string; documentId?: string };

async function fetchRemote(token: string, driver: Driver, id: string) {
  const meta = await driver.meta(token, id);
  if (meta.gone) throw new ConnectorError("This file was deleted.");
  if (!detectType(meta.name)) throw new ConnectorError(`Unsupported file type (${meta.name}). Use PDF, DOCX, XLSX, PPTX, TXT or MD (Google Docs come in as Word files).`);
  const data = await driver.download(token, id, meta);
  if (data.length > MAX_UPLOAD_BYTES) throw new ConnectorError("File is larger than 25 MB.");
  return { meta, data };
}

type Existing = { id: string; filename: string; source_id: string; source_connection_id: string | null };

/** Import picked files into a Vault. Each keeps its source id so sync can bring in new versions. */
export async function importFiles(orgId: string, userId: string, vaultId: string, connectionId: string, ids: string[], folderId: string | null): Promise<ImportResult[]> {
  await requireSwitch(orgId, "connectors");
  const { conn, have } = await withOrg(orgId, async (db) => {
    await requireVault(db, userId, vaultId, "edit");
    const c = await requireConnection(db, userId, connectionId);
    const existing = await db.query<Existing>("SELECT id, filename, source_id, source_connection_id FROM documents WHERE vault_id = $1 AND source_provider = $2", [vaultId, c.provider]);
    return { conn: c, have: new Map(existing.rows.map((r) => [documentKey(c.provider, r.source_id), r])) };
  });
  const driver = driverFor(conn.provider, conn.config);
  const token = await accessToken(orgId, conn);
  /** A file whose account was disconnected: check this account can read it, then let it sync again. */
  const relink = async (old: Existing, id: string): Promise<ImportResult> => {
    if ((await driver.meta(token, old.source_id)).gone) throw new ConnectorError("This file was deleted.");
    await withOrg(orgId, (db) => db.query("UPDATE documents SET source_connection_id = $2, source_account = $3 WHERE id = $1", [old.id, conn.id, conn.account_email]));
    return { id, filename: old.filename, ok: true, documentId: old.id };
  };
  const one = async (id: string): Promise<ImportResult> => {
    const old = have.get(documentKey(conn.provider, id));
    if (old?.source_connection_id) return { id, filename: old.filename, ok: false, error: ALREADY_HERE };
    try {
      if (old) return await relink(old, id);
      const { meta, data } = await fetchRemote(token, driver, id);
      const result = await ingestFile(orgId, userId, vaultId, new File([new Uint8Array(data)], meta.name), folderId);
      if (result.documentId) {
        await withOrg(orgId, (db) =>
          db.query(
            `UPDATE documents SET source_provider = $2, source_id = $3, source_version = $4, source_url = $5, source_connection_id = $6, source_label = $7, source_account = $8, source_synced_at = now()
              WHERE id = $1`,
            [result.documentId, conn.provider, id, meta.version, meta.url, conn.id, meta.label ?? null, conn.account_email],
          ),
        );
      }
      return { id, filename: result.filename, ok: result.ok, error: result.error, documentId: result.documentId };
    } catch (err) {
      return { id, filename: id, ok: false, error: err instanceof Error ? err.message : "Import failed." };
    }
  };
  // One at a time, to stay well inside the services' rate limits.
  const results = await ids.reduce<Promise<ImportResult[]>>(async (prev, id) => [...(await prev), await one(id)], Promise.resolve([]));
  await withOrg(orgId, (db) => audit(db, orgId, userId, "connector.imported", PROVIDER_LABEL[conn.provider], { vaultId, files: results.filter((r) => r.ok).length }));
  return results;
}

type LinkedDoc = { id: string; source_id: string; source_version: string | null; status: string };

/** Check one connection's linked files. A changed file becomes a new version. Returns how many changed. */
async function syncConnection(orgId: string, conn: ConnectionRow & { tokens: string }): Promise<number> {
  const docs = await withOrg(orgId, (db) =>
    db.query<LinkedDoc>("SELECT id, source_id, source_version, status FROM documents WHERE source_connection_id = $1 AND status = 'ready'", [conn.id]),
  );
  if (!docs.rows.length) return 0;
  const driver = driverFor(conn.provider, conn.config);
  const token = await accessToken(orgId, conn);
  const one = async (doc: LinkedDoc): Promise<number> => {
    const meta = await driver.meta(token, doc.source_id);
    if (meta.gone || meta.version === doc.source_version) return 0;
    const { data } = await fetchRemote(token, driver, doc.source_id);
    await uploadVersion(orgId, conn.user_id, doc.id, new File([new Uint8Array(data)], meta.name));
    await withOrg(orgId, (db) =>
      db.query("UPDATE documents SET source_version = $2, source_url = $3, source_label = COALESCE($4, source_label), source_synced_at = now() WHERE id = $1", [
        doc.id,
        meta.version,
        meta.url,
        meta.label ?? null,
      ]),
    );
    return 1;
  };
  const counts = await docs.rows.reduce<Promise<{ changed: number; errors: string[] }>>(async (prev, doc) => {
    const acc = await prev;
    try {
      return { ...acc, changed: acc.changed + (await one(doc)) };
    } catch (err) {
      return { ...acc, errors: [...acc.errors, err instanceof Error ? err.message : "Sync failed."] };
    }
  }, Promise.resolve({ changed: 0, errors: [] }));
  await withOrg(orgId, (db) =>
    db.query("UPDATE connections SET last_sync_at = now(), last_error = $2 WHERE id = $1", [conn.id, counts.errors[0]?.slice(0, ERROR_MAX) ?? null]),
  );
  return counts.changed;
}

/** Drop a person's file-app links when they leave the firm, so nothing keeps syncing with their sign-in. */
export async function forgetConnections(orgId: string, userId: string): Promise<number> {
  return withOrg(orgId, async (db) => (await db.query("DELETE FROM connections WHERE user_id = $1", [userId])).rowCount ?? 0);
}

/** Job: sync every connection in the firm. One bad connection does not stop the others. */
export async function syncOrg(orgId: string): Promise<number> {
  if (!secretsReady()) return 0;
  if (!(await getFirmSettings(orgId)).connectors) return 0;
  const conns = await withOrg(orgId, (db) =>
    db.query<ConnectionRow & { tokens: string }>(
      `SELECT ${CONN_COLUMNS} FROM connections WHERE status = 'active'`,
    ),
  );
  const one = async (c: ConnectionRow & { tokens: string }): Promise<number> => {
    try {
      return await syncConnection(orgId, c);
    } catch (err) {
      // An expired sign-in has its own message already.
      await withOrg(orgId, (db) => db.query("UPDATE connections SET last_error = $2 WHERE id = $1 AND status = 'active'", [c.id, (err as Error).message.slice(0, ERROR_MAX)]));
      return 0;
    }
  };
  const changed = await Promise.all(conns.rows.map(one));
  return changed.reduce((a, b) => a + b, 0);
}
