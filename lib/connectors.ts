import "server-only";
import { getFirmSettings } from "./orgs";
import crypto from "node:crypto";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { requireVault } from "./access";
import { BAD_GATEWAY, BAD_REQUEST, HttpError, notFound } from "./errors";
import { detectType, MAX_UPLOAD_BYTES } from "./parse";
import { ingestFile } from "./vaults";
import { uploadVersion } from "./versions";
import { open, seal, secretsReady } from "./secretbox";

export type Provider = "google" | "microsoft";
export const PROVIDERS: readonly Provider[] = ["google", "microsoft"];

export const PROVIDER_LABEL: Record<Provider, string> = { google: "Google Drive", microsoft: "Microsoft 365 (OneDrive and SharePoint)" };

type Tokens = { access_token: string; refresh_token?: string; expires_at: number };
type TokenReply = { access_token: string; refresh_token?: string; expires_in?: number };

export type RemoteItem = { id: string; name: string; folder: boolean; size: number; modified: string; importable: boolean };
type RemoteMeta = { name: string; version: string; url: string; gone: boolean; exportAs: string | null };

/** A file service failed or refused. Shown to the user as a 502 with the message. */
export class ConnectorError extends HttpError {
  constructor(message: string) {
    super(BAD_GATEWAY, message);
  }
}

const SECOND_MS = 1000;
/** Refresh an access token this long before it runs out. */
const REFRESH_EARLY_MS = 120_000;
const DEFAULT_TOKEN_SECONDS = 3600;
const VERIFIER_BYTES = 32;
const LIST_LIMIT = 200;
const ERROR_MAX = 300;

const GOOGLE_DOC = "application/vnd.google-apps.document";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Strips one trailing slash from a URL. Matches the "/" in "https://x.com/"; leaves "https://x.com" alone.
// https://regex101.com/?regex=%5C%2F%24&testString=https%3A%2F%2Fx.com%2F
const env = (name: string, fallback = "") => (process.env[name] ?? "").replace(/\/$/, "") || fallback;

export const googleAuthUrl = () => env("GOOGLE_AUTH_URL", "https://accounts.google.com/o/oauth2/v2/auth");
export const googleTokenUrl = () => env("GOOGLE_TOKEN_URL", "https://oauth2.googleapis.com/token");
export const googleApi = () => env("GOOGLE_API_URL", "https://www.googleapis.com");
export const msLogin = () => `${env("MS_LOGIN_URL", "https://login.microsoftonline.com")}/${env("MS_TENANT", "common")}/oauth2/v2.0`;
export const msGraph = () => env("MS_GRAPH_URL", "https://graph.microsoft.com/v1.0");

const GOOGLE_SCOPES = "openid email profile https://www.googleapis.com/auth/drive.file";
const MS_SCOPES = "offline_access openid email profile User.Read Files.Read.All Sites.Read.All Mail.Read";

export function redirectUri(provider: Provider): string {
  return `${env("APP_URL", "http://localhost:3000")}/api/connectors/${provider}/callback`;
}

const CONFIGURED: Record<Provider, () => boolean> = {
  google: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  microsoft: () => Boolean(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET),
};

export function isConfigured(provider: Provider): boolean {
  return secretsReady() && CONFIGURED[provider]();
}

export function isProvider(value: unknown): value is Provider {
  return value === "google" || value === "microsoft";
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

async function call(url: string, token: string): Promise<Response> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const text = (await res.text()).slice(0, ERROR_MAX);
    throw new ConnectorError(`The file service answered ${res.status}: ${text || res.statusText}`);
  }
  return res;
}

async function getJson<T>(url: string, token: string): Promise<T> {
  return (await call(url, token)).json() as Promise<T>;
}

async function postToken(url: string, form: Record<string, string>): Promise<TokenReply> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form) });
  const data = (await res.json().catch(() => ({}))) as TokenReply & { error?: string; error_description?: string };
  if (!res.ok || !data.access_token) throw new ConnectorError(data.error_description || data.error || "Sign-in failed. Try connecting again.");
  return data;
}

function toTokens(reply: TokenReply, old?: Tokens): Tokens {
  return {
    access_token: reply.access_token,
    refresh_token: reply.refresh_token ?? old?.refresh_token,
    expires_at: Date.now() + (reply.expires_in ?? DEFAULT_TOKEN_SECONDS) * SECOND_MS,
  };
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------

type Driver = {
  authUrl: (state: string, challenge: string) => string;
  tokenUrl: () => string;
  client: () => { client_id: string; client_secret: string };
  account: (token: string) => Promise<{ email: string; name: string }>;
  list: (token: string, folder: string, q: string) => Promise<RemoteItem[]>;
  meta: (token: string, id: string) => Promise<RemoteMeta>;
  download: (token: string, id: string, meta: RemoteMeta) => Promise<Buffer>;
};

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

const VIRTUAL_ROOT: RemoteItem[] = [
  { id: "shared", name: "Shared with me", folder: true, size: 0, modified: "", importable: false },
  { id: "sites", name: "SharePoint sites", folder: true, size: 0, modified: "", importable: false },
];

const GRAPH_LISTS: Record<string, (token: string, folder: string) => Promise<RemoteItem[]>> = {
  "": async (token) => {
    const r = await getJson<{ value: GraphItem[] }>(`${msGraph()}/me/drive/root/children?$top=${LIST_LIMIT}`, token);
    return [...VIRTUAL_ROOT, ...r.value.map(graphItem)];
  },
  shared: async (token) => (await getJson<{ value: GraphItem[] }>(`${msGraph()}/me/drive/sharedWithMe?$top=${LIST_LIMIT}`, token)).value.map(graphItem),
  sites: async (token) =>
    (await getJson<{ value: GraphSite[] }>(`${msGraph()}/sites?search=*&$top=${LIST_LIMIT}`, token)).value.map((s) => ({
      id: `site:${s.id}`,
      name: s.displayName || s.name || "Site",
      folder: true,
      size: 0,
      modified: s.lastModifiedDateTime ?? "",
      importable: false,
    })),
};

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
    if (q) {
      const r = await getJson<{ value: GraphItem[] }>(`${msGraph()}/me/drive/root/search(q='${encodeURIComponent(odataQuote(q))}')?$top=${LIST_LIMIT}`, token);
      return r.value.map(graphItem);
    }
    if (GRAPH_LISTS[folder]) return GRAPH_LISTS[folder](token, folder);
    if (folder.startsWith("site:")) {
      const site = encodeURIComponent(folder.slice("site:".length));
      return (await getJson<{ value: GraphItem[] }>(`${msGraph()}/sites/${site}/drive/root/children?$top=${LIST_LIMIT}`, token)).value.map(graphItem);
    }
    const { drive, item } = splitGraphId(folder);
    return (await getJson<{ value: GraphItem[] }>(`${msGraph()}/drives/${drive}/items/${item}/children?$top=${LIST_LIMIT}`, token)).value.map(graphItem);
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

const DRIVERS: Record<Provider, Driver> = { google, microsoft };

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

/** Start a sign-in: returns the provider's URL and the secrets to keep in a cookie until it comes back. */
export function startAuth(provider: Provider): { url: string; state: string; verifier: string } {
  const state = crypto.randomBytes(VERIFIER_BYTES).toString("base64url");
  const verifier = crypto.randomBytes(VERIFIER_BYTES).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { url: DRIVERS[provider].authUrl(state, challenge), state, verifier };
}

/** Finish a sign-in: trade the code for tokens and save the connection (one per person per provider). */
export async function finishAuth(orgId: string, userId: string, provider: Provider, code: string, verifier: string): Promise<string> {
  const d = DRIVERS[provider];
  const reply = await postToken(d.tokenUrl(), { ...d.client(), grant_type: "authorization_code", code, redirect_uri: redirectUri(provider), code_verifier: verifier });
  const tokens = toTokens(reply);
  const who = await d.account(tokens.access_token);
  return withOrg(orgId, async (db) => {
    const r = await db.query<{ id: string }>(
      `INSERT INTO connections (org_id, user_id, provider, account_email, account_name, tokens) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (org_id, user_id, provider) DO UPDATE SET account_email = EXCLUDED.account_email, account_name = EXCLUDED.account_name,
         tokens = EXCLUDED.tokens, status = 'active', last_error = NULL
       RETURNING id`,
      [orgId, userId, provider, who.email, who.name, seal(tokens)],
    );
    await audit(db, orgId, userId, "connector.connected", PROVIDER_LABEL[provider], { connectionId: r.rows[0].id, account: who.email });
    return r.rows[0].id;
  });
}

export type ConnectionRow = { id: string; user_id: string; provider: Provider; account_email: string; account_name: string; status: string; last_error: string | null; last_sync_at: Date | null };

export async function listConnections(db: Db, userId: string): Promise<(ConnectionRow & { files: number })[]> {
  const r = await db.query<ConnectionRow & { files: number }>(
    `SELECT c.id, c.user_id, c.provider, c.account_email, c.account_name, c.status, c.last_error, c.last_sync_at,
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
        "SELECT id, user_id, provider, account_email, account_name, status, last_error, last_sync_at, tokens FROM connections WHERE id = $1 AND user_id = $2",
        [connectionId, userId],
      )
    : null;
  if (!r?.rows.length) throw notFound("Connection");
  return r.rows[0];
}

/** A working access token, refreshed if it is about to run out. A failed refresh marks the connection. */
export async function accessToken(orgId: string, conn: { id: string; provider: Provider; tokens: string }): Promise<string> {
  const tokens = open<Tokens>(conn.tokens);
  if (tokens.expires_at - REFRESH_EARLY_MS > Date.now()) return tokens.access_token;
  const d = DRIVERS[conn.provider];
  try {
    if (!tokens.refresh_token) throw new ConnectorError("No refresh token.");
    const next = toTokens(await postToken(d.tokenUrl(), { ...d.client(), grant_type: "refresh_token", refresh_token: tokens.refresh_token }), tokens);
    await withOrg(orgId, (db) => db.query("UPDATE connections SET tokens = $2, status = 'active', last_error = NULL WHERE id = $1", [conn.id, seal(next)]));
    return next.access_token;
  } catch {
    const message = `Sign-in to ${PROVIDER_LABEL[conn.provider]} expired. Connect it again.`;
    await withOrg(orgId, (db) => db.query("UPDATE connections SET status = 'error', last_error = $2 WHERE id = $1", [conn.id, message]));
    throw new ConnectorError(message);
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
    const token = open<Tokens>(conn.tokens);
    await fetch(`${env("GOOGLE_REVOKE_URL", "https://oauth2.googleapis.com/revoke")}?token=${encodeURIComponent(token.refresh_token ?? token.access_token)}`, { method: "POST" }).catch(() => null);
  }
}

// ---------------------------------------------------------------------------
// Browse, import and sync
// ---------------------------------------------------------------------------

export async function browse(orgId: string, userId: string, connectionId: string, folder: string, q: string): Promise<RemoteItem[]> {
  const conn = await withOrg(orgId, (db) => requireConnection(db, userId, connectionId));
  return DRIVERS[conn.provider].list(await accessToken(orgId, conn), folder, q);
}

/** A short-lived access token for the Google Picker in the user's own browser. */
export async function pickerToken(orgId: string, userId: string, connectionId: string): Promise<string> {
  const conn = await withOrg(orgId, (db) => requireConnection(db, userId, connectionId));
  if (conn.provider !== "google") throw new HttpError(BAD_REQUEST, "The file picker is for Google Drive.");
  return accessToken(orgId, conn);
}

export type ImportResult = { id: string; filename: string; ok: boolean; error?: string; documentId?: string };

async function fetchRemote(token: string, driver: Driver, id: string) {
  const meta = await driver.meta(token, id);
  if (meta.gone) throw new ConnectorError("This file was deleted.");
  if (!detectType(meta.name)) throw new ConnectorError("Unsupported file type. Use PDF, DOCX, TXT, or MD (Google Docs come in as Word files).");
  const data = await driver.download(token, id, meta);
  if (data.length > MAX_UPLOAD_BYTES) throw new ConnectorError("File is larger than 25 MB.");
  return { meta, data };
}

/** Import picked files into a Vault. Each keeps its source id so sync can bring in new versions. */
export async function importFiles(orgId: string, userId: string, vaultId: string, connectionId: string, ids: string[], folderId: string | null): Promise<ImportResult[]> {
  const { conn, have } = await withOrg(orgId, async (db) => {
    await requireVault(db, userId, vaultId, "edit");
    const c = await requireConnection(db, userId, connectionId);
    const existing = await db.query<{ source_id: string }>("SELECT source_id FROM documents WHERE vault_id = $1 AND source_provider = $2 AND source_id = ANY($3)", [
      vaultId,
      c.provider,
      ids,
    ]);
    return { conn: c, have: new Set(existing.rows.map((r) => r.source_id)) };
  });
  const driver = DRIVERS[conn.provider];
  const token = await accessToken(orgId, conn);
  const one = async (id: string): Promise<ImportResult> => {
    if (have.has(id)) return { id, filename: id, ok: false, error: "Already in this Vault." };
    try {
      const { meta, data } = await fetchRemote(token, driver, id);
      const result = await ingestFile(orgId, userId, vaultId, new File([new Uint8Array(data)], meta.name), folderId);
      if (result.documentId) {
        await withOrg(orgId, (db) =>
          db.query(
            `UPDATE documents SET source_provider = $2, source_id = $3, source_version = $4, source_url = $5, source_connection_id = $6, source_synced_at = now()
              WHERE id = $1`,
            [result.documentId, conn.provider, id, meta.version, meta.url, conn.id],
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
  const driver = DRIVERS[conn.provider];
  const token = await accessToken(orgId, conn);
  const one = async (doc: LinkedDoc): Promise<number> => {
    const meta = await driver.meta(token, doc.source_id);
    if (meta.gone || meta.version === doc.source_version) return 0;
    const { data } = await fetchRemote(token, driver, doc.source_id);
    await uploadVersion(orgId, conn.user_id, doc.id, new File([new Uint8Array(data)], meta.name));
    await withOrg(orgId, (db) =>
      db.query("UPDATE documents SET source_version = $2, source_url = $3, source_synced_at = now() WHERE id = $1", [doc.id, meta.version, meta.url]),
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

/** Job: sync every connection in the firm. One bad connection does not stop the others. */
export async function syncOrg(orgId: string): Promise<number> {
  if (!secretsReady()) return 0;
  if (!(await getFirmSettings(orgId)).connectors) return 0;
  const conns = await withOrg(orgId, (db) =>
    db.query<ConnectionRow & { tokens: string }>(
      "SELECT id, user_id, provider, account_email, account_name, status, last_error, last_sync_at, tokens FROM connections WHERE status = 'active'",
    ),
  );
  const changed = await Promise.all(conns.rows.map((c) => syncConnection(orgId, c).catch(() => 0)));
  return changed.reduce((a, b) => a + b, 0);
}
