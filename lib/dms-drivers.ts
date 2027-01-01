import "server-only";
import { detectType } from "./parse";
import { BAD_REQUEST, HttpError } from "./errors";
import { allPages, asList, ConnectorError, env, getJson, postForm, redirectUri, call, type ConnConfig, type Driver, type RemoteItem, type RemoteMeta, type Saved } from "./connector-http";

/**
 * iManage Work (REST API v2) and NetDocuments (REST API v1).
 * Both vendors keep their API reference behind a partner sign-in, so every path is in the
 * IMANAGE_PATHS and NETDOCS_PATHS maps below. Check them against a sandbox before go-live
 * (docs/DMS.md lists what to check).
 */

const LIST_LIMIT = 200;
const SAVED_COMMENT = "Saved from Whitlock";

// ---------------------------------------------------------------------------
// iManage Work
// ---------------------------------------------------------------------------

export const imanageHost = (config: ConnConfig = {}) => config.host || env("IMANAGE_URL", "https://cloudimanage.com");

const IMANAGE_PATHS = {
  authorize: "/auth/oauth2/authorize",
  token: "/auth/oauth2/token",
  discovery: "/api",
  library: (customer: string, library: string) => `/work/api/v2/customers/${customer}/libraries/${library}`,
  workspaces: "/workspaces",
  workspaceChildren: (id: string) => `/workspaces/${id}/children`,
  folderChildren: (id: string) => `/folders/${id}/children`,
  folderDocuments: (id: string) => `/folders/${id}/documents`,
  versions: (id: string) => `/documents/${id}/versions`,
  download: (id: string) => `/documents/${id}/download`,
  link: (id: string) => `/work/link/d/${id}`,
} as const;

type ImDoc = { id: string; name?: string; extension?: string; size?: number; edit_date?: string; document_number?: number | string; version?: number | string };
type ImContainer = { id: string; name?: string; custom1?: string; custom2?: string; edit_date?: string };
type ImDiscovery = {
  data?: {
    user?: { id?: string; email?: string; full_name?: string; name?: string; customer_id?: number | string };
    work?: { libraries?: { alias?: string; id?: string }[]; preferred_library?: string };
  };
};

const fileName = (name: string, ext?: string) => (ext && !name.toLowerCase().endsWith(`.${ext.toLowerCase()}`) ? `${name}.${ext}` : name);
const enc = encodeURIComponent;

/** The library is the part of an iManage id before "!": "ACTIVE" in "ACTIVE!1234.3". */
function libraryOf(id: string, fallback: string): string {
  const at = id.indexOf("!");
  return at > 0 ? id.slice(0, at) : fallback;
}

/**
 * The same document across versions. iManage ids carry the version ("ACTIVE!1001.3" is version 3 of
 * document 1001), so compare by what comes before the last dot. NetDocuments ids stay the same.
 */
export function documentKey(provider: string, id: string): string {
  if (provider !== "imanage") return id;
  const dot = id.lastIndexOf(".");
  return dot > id.indexOf("!") ? id.slice(0, dot) : id;
}

/** Split a name like "Lease.docx" into name and extension. */
function splitName(filename: string): { name: string; extension: string } {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? { name: filename.slice(0, dot), extension: filename.slice(dot + 1).toLowerCase() } : { name: filename, extension: "" };
}

function checkPrefix(id: string, prefix: string): string {
  if (!id.startsWith(prefix) || id.length === prefix.length) throw new HttpError(BAD_REQUEST, "Bad folder id.");
  return id.slice(prefix.length);
}

export function imanageDriver(config: ConnConfig = {}): Driver {
  const host = imanageHost(config);
  const customer = config.customerId ?? "";
  const lib = (id = "") => `${host}${IMANAGE_PATHS.library(enc(customer), enc(libraryOf(id, config.library ?? "")))}`;
  const label = (d: ImDoc) => `iManage ${d.document_number ?? ""}.${d.version ?? ""}`;
  /** Every page of an iManage list. */
  const all = <T>(token: string, url: string, params: Record<string, string>, toItem: (x: T) => RemoteItem) =>
    allPages<number>(async (offset = 0) => {
      const r = await getJson<{ data?: T[] }>(`${url}?${new URLSearchParams({ ...params, limit: String(LIST_LIMIT), offset: String(offset) })}`, token);
      const rows = r.data ?? [];
      return { items: rows.map(toItem), next: rows.length < LIST_LIMIT ? null : offset + LIST_LIMIT };
    });
  const folderItem = (f: ImContainer): RemoteItem => ({ id: `f:${f.id}`, name: f.name ?? f.id, folder: true, size: 0, modified: f.edit_date ?? "", importable: false });
  const docItem = (d: ImDoc): RemoteItem => {
    const name = fileName(d.name ?? d.id, d.extension);
    return { id: d.id, name, folder: false, size: d.size ?? 0, modified: d.edit_date ?? "", importable: Boolean(detectType(name)) };
  };
  const latest = async (token: string, id: string): Promise<ImDoc> => {
    const r = await getJson<{ data?: ImDoc[] }>(`${lib(id)}${IMANAGE_PATHS.versions(enc(id))}`, token);
    const all = r.data ?? [];
    if (!all.length) throw new ConnectorError("This iManage document has no versions you can see.");
    return all.reduce((a, b) => (Number(b.version) > Number(a.version) ? b : a));
  };
  const saved = (d: ImDoc): Saved => ({ id: d.id, version: String(d.version ?? ""), label: label(d), url: `${host}${IMANAGE_PATHS.link(enc(d.id))}` });
  const profile = (filename: string) => {
    const { name, extension } = splitName(filename);
    return JSON.stringify({ doc_profile: { name, extension, comment: SAVED_COMMENT } });
  };
  return {
    authUrl: (state, challenge) =>
      `${host}${IMANAGE_PATHS.authorize}?${new URLSearchParams({
        response_type: "code",
        client_id: process.env.IMANAGE_CLIENT_ID ?? "",
        redirect_uri: redirectUri("imanage"),
        scope: "user",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
      })}`,
    tokenUrl: () => `${host}${IMANAGE_PATHS.token}`,
    client: () => ({ client_id: process.env.IMANAGE_CLIENT_ID ?? "", client_secret: process.env.IMANAGE_CLIENT_SECRET ?? "" }),
    account: async (token) => {
      const r = await getJson<ImDiscovery>(`${host}${IMANAGE_PATHS.discovery}`, token);
      const user = r.data?.user ?? {};
      const libraries = r.data?.work?.libraries ?? [];
      const library = r.data?.work?.preferred_library || libraries[0]?.alias || libraries[0]?.id || "";
      if (!user.customer_id || !library) throw new ConnectorError("iManage did not say which customer and library this account uses.");
      return { email: user.email ?? user.id ?? "", name: user.full_name ?? user.name ?? "", config: { customerId: String(user.customer_id), library, host } };
    },
    list: async (token, folder, q) => {
      if (!folder || q) {
        return all<ImContainer>(token, `${lib()}${IMANAGE_PATHS.workspaces}`, { name: q }, (w) => ({
          id: `ws:${w.id}`,
          name: [w.name ?? w.id, [w.custom1, w.custom2].filter(Boolean).join("-")].filter(Boolean).join(" · "),
          folder: true,
          size: 0,
          modified: w.edit_date ?? "",
          importable: false,
        }));
      }
      if (folder.startsWith("ws:")) {
        const id = checkPrefix(folder, "ws:");
        return all<ImContainer>(token, `${lib(id)}${IMANAGE_PATHS.workspaceChildren(enc(id))}`, {}, folderItem);
      }
      const id = checkPrefix(folder, "f:");
      const [subs, docs] = await Promise.all([
        // A folder's children can include its documents. They come from the second call, so they are not folders here.
        all<ImContainer>(token, `${lib(id)}${IMANAGE_PATHS.folderChildren(enc(id))}`, {}, (f) => ({ ...folderItem(f), folder: !("document_number" in f) })),
        all<ImDoc>(token, `${lib(id)}${IMANAGE_PATHS.folderDocuments(enc(id))}`, {}, docItem),
      ]);
      return asList([...subs.filter((f) => f.folder), ...docs], subs.more || docs.more);
    },
    meta: async (token, id): Promise<RemoteMeta> => {
      const d = await latest(token, id);
      return { name: fileName(d.name ?? d.id, d.extension), version: String(d.version ?? ""), url: saved(d).url, gone: false, exportAs: null, label: label(d), ref: d.id };
    },
    download: async (token, id, meta) => Buffer.from(await (await call(`${lib(id)}${IMANAGE_PATHS.download(enc(meta.ref ?? id))}`, token)).arrayBuffer()),
    saveVersion: async (token, id, filename, data) => {
      const d = await latest(token, id);
      const r = await postForm<{ data?: ImDoc }>(`${lib(d.id)}${IMANAGE_PATHS.versions(enc(d.id))}`, token, { profile: profile(filename) }, { part: "file", filename, data });
      if (!r.data?.id) throw new ConnectorError("iManage did not return the new version.");
      return saved(r.data);
    },
    saveNew: async (token, folder, filename, data) => {
      const id = checkPrefix(folder, "f:");
      const r = await postForm<{ data?: ImDoc }>(`${lib(id)}${IMANAGE_PATHS.folderDocuments(enc(id))}`, token, { profile: profile(filename) }, { part: "file", filename, data });
      if (!r.data?.id) throw new ConnectorError("iManage did not return the new document.");
      return saved(r.data);
    },
  };
}

// ---------------------------------------------------------------------------
// NetDocuments
// ---------------------------------------------------------------------------

/** The sign-in page and API differ by region (US vault, EU, AU, DE): set both for a firm outside the US. */
export const netdocsAuthUrl = () => env("NETDOCS_AUTH_URL", "https://vault.netvoyage.com/neWeb2/OAuth.aspx");
export const netdocsApi = () => env("NETDOCS_API_URL", "https://api.vault.netvoyage.com");

const NETDOCS_PATHS = {
  token: "/v1/OAuth",
  user: "/v1/User/info",
  cabinets: "/v1/User/cabinets",
  search: (cabinet: string) => `/v1/Search/${cabinet}`,
  content: (id: string) => `/v1/Folder/${id}/content`,
  info: (id: string) => `/v1/Document/${id}/info`,
  download: (id: string) => `/v1/Document/${id}`,
  newVersion: (id: string) => `/v1/Document/${id}/new-version`,
  upload: "/v1/Document",
} as const;

/** NetDocuments containers: folders and workspaces come back as items with these extensions. */
const ND_CONTAINERS = new Set(["ndfld", "ndws", "ndsq", "ndcs"]);

type NdAttrs = { id?: string; envId?: string; name?: string; extension?: string; size?: number; modified?: string; version?: number | string; url?: string };
type NdItem = NdAttrs & { standardAttributes?: NdAttrs };
type NdList = { standardList?: NdItem[]; list?: NdItem[] } | NdItem[];

const ndAttrs = (x: NdItem): NdAttrs => ({ ...x, ...x.standardAttributes });
const ndItems = (r: NdList): NdAttrs[] => (Array.isArray(r) ? r : (r.standardList ?? r.list ?? [])).map(ndAttrs);

export function netdocsDriver(): Driver {
  const api = netdocsApi();
  const label = (a: NdAttrs) => `NetDocuments ${a.id ?? ""} v${a.version ?? ""}`;
  const item = (a: NdAttrs): RemoteItem => {
    const ext = (a.extension ?? "").toLowerCase();
    if (ND_CONTAINERS.has(ext)) return { id: `f:${a.id ?? ""}`, name: a.name ?? a.id ?? "", folder: true, size: 0, modified: a.modified ?? "", importable: false };
    const name = fileName(a.name ?? a.id ?? "", a.extension);
    return { id: a.id ?? "", name, folder: false, size: a.size ?? 0, modified: a.modified ?? "", importable: Boolean(detectType(name)) };
  };
  const saved = (a: NdAttrs): Saved => ({ id: a.id ?? "", version: String(a.version ?? ""), label: label(a), url: a.url ?? "" });
  /** Every page of a NetDocuments list. */
  const all = (token: string, url: string, params: Record<string, string>) =>
    allPages<number>(async (skip = 0) => {
      const page = { ...params, $top: String(LIST_LIMIT), ...(skip ? { $skip: String(skip) } : {}) };
      const rows = ndItems(await getJson<NdList>(`${url}?${new URLSearchParams(page)}`, token));
      return { items: rows.map(item), next: rows.length < LIST_LIMIT ? null : skip + LIST_LIMIT };
    });
  const info = async (token: string, id: string) => ndAttrs(await getJson<NdItem>(`${api}${NETDOCS_PATHS.info(enc(id))}`, token));
  return {
    authUrl: (state) =>
      `${netdocsAuthUrl()}?${new URLSearchParams({
        client_id: process.env.NETDOCS_CLIENT_ID ?? "",
        scope: "read edit",
        response_type: "code",
        redirect_uri: redirectUri("netdocuments"),
        state,
      })}`,
    tokenUrl: () => `${api}${NETDOCS_PATHS.token}`,
    client: () => ({ client_id: process.env.NETDOCS_CLIENT_ID ?? "", client_secret: process.env.NETDOCS_CLIENT_SECRET ?? "" }),
    basicAuth: true,
    account: async (token) => {
      const me = await getJson<{ email?: string; id?: string; displayName?: string; name?: string }>(`${api}${NETDOCS_PATHS.user}`, token);
      return { email: me.email ?? me.id ?? "", name: me.displayName ?? me.name ?? "" };
    },
    list: async (token, folder, q) => {
      if (!folder) {
        const cabs = await getJson<{ id: string; name?: string }[]>(`${api}${NETDOCS_PATHS.cabinets}`, token);
        return cabs.map((c) => ({ id: `cab:${c.id}`, name: c.name ?? c.id, folder: true, size: 0, modified: "", importable: false }));
      }
      if (folder.startsWith("cab:")) {
        const cabinet = checkPrefix(folder, "cab:");
        // Workspaces in the cabinet, or anything matching the search words.
        const query = q ? q : "=11(ndws)";
        return all(token, `${api}${NETDOCS_PATHS.search(enc(cabinet))}`, { q: query });
      }
      const id = checkPrefix(folder, "f:");
      return all(token, `${api}${NETDOCS_PATHS.content(enc(id))}`, {});
    },
    meta: async (token, id) => {
      const a = await info(token, id);
      return { name: fileName(a.name ?? id, a.extension), version: String(a.version ?? ""), url: a.url ?? "", gone: false, exportAs: null, label: label({ ...a, id }), ref: id };
    },
    download: async (token, id) => Buffer.from(await (await call(`${api}${NETDOCS_PATHS.download(enc(id))}`, token)).arrayBuffer()),
    saveVersion: async (token, id, filename, data) => {
      await postForm<unknown>(`${api}${NETDOCS_PATHS.newVersion(enc(id))}`, token, { extension: splitName(filename).extension }, { part: "file", filename, data });
      const a = await info(token, id);
      return saved({ ...a, id });
    },
    saveNew: async (token, folder, filename, data) => {
      const id = checkPrefix(folder, "f:");
      const { name, extension } = splitName(filename);
      const r = ndAttrs(await postForm<NdItem>(`${api}${NETDOCS_PATHS.upload}`, token, { action: "upload", name, extension, destination: id }, { part: "file", filename, data }));
      if (!r.id) throw new ConnectorError("NetDocuments did not return the new document.");
      return saved(r);
    },
  };
}
