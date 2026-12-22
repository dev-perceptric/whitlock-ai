import "server-only";
import { FILE_MS, outbound } from "./outbound";
import { BAD_GATEWAY, HttpError } from "./errors";

/** A file service failed or refused. Shown to the user as a 502 with the message. */
export class ConnectorError extends HttpError {
  constructor(message: string) {
    super(BAD_GATEWAY, message);
  }
}

export type Tokens = { access_token: string; refresh_token?: string; expires_at: number };
export type TokenReply = { access_token: string; refresh_token?: string; expires_in?: number };

export type RemoteItem = { id: string; name: string; folder: boolean; size: number; modified: string; importable: boolean };
/** `label` is the number people know the file by ("iManage 1234.3"); `ref` is the id of its latest version. */
export type RemoteMeta = { name: string; version: string; url: string; gone: boolean; exportAs: string | null; label?: string; ref?: string };
/** A file saved to a document system: its id, version and label there. */
export type Saved = { id: string; version: string; label: string; url: string };

/** Extra settings saved with a connection, such as the iManage customer id. */
export type ConnConfig = Record<string, string>;

export type Driver = {
  authUrl: (state: string, challenge: string) => string;
  tokenUrl: () => string;
  client: () => { client_id: string; client_secret: string };
  /** Send the client id and secret as HTTP Basic auth on token calls (NetDocuments) instead of in the form. */
  basicAuth?: boolean;
  account: (token: string) => Promise<{ email: string; name: string; config?: ConnConfig }>;
  list: (token: string, folder: string, q: string) => Promise<RemoteItem[]>;
  meta: (token: string, id: string) => Promise<RemoteMeta>;
  download: (token: string, id: string, meta: RemoteMeta) => Promise<Buffer>;
  /** Save a file as a new version of a document there. Only the document systems have this. */
  saveVersion?: (token: string, id: string, filename: string, data: Buffer) => Promise<Saved>;
  /** Save a file as a new document in a folder there. */
  saveNew?: (token: string, folder: string, filename: string, data: Buffer) => Promise<Saved>;
};

const SECOND_MS = 1000;
const DEFAULT_TOKEN_SECONDS = 3600;
export const ERROR_MAX = 300;

// Strips one trailing slash from a URL. Matches the "/" in "https://x.com/"; leaves "https://x.com" alone.
// https://regex101.com/?regex=%5C%2F%24&testString=https%3A%2F%2Fx.com%2F
export const env = (name: string, fallback = "") => (process.env[name] ?? "").replace(/\/$/, "") || fallback;

export function redirectUri(provider: string): string {
  return `${env("APP_URL", "http://localhost:3000")}/api/connectors/${provider}/callback`;
}

async function failed(res: Response): Promise<never> {
  const text = (await res.text()).slice(0, ERROR_MAX);
  throw new ConnectorError(`The file service answered ${res.status}: ${text || res.statusText}`);
}

export async function call(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const res = await outbound(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` } }, FILE_MS);
  if (!res.ok) await failed(res);
  return res;
}

export async function getJson<T>(url: string, token: string): Promise<T> {
  return (await call(url, token)).json() as Promise<T>;
}

/** POST a multipart form: a file plus named text fields. */
export async function postForm<T>(url: string, token: string, fields: Record<string, string>, file: { part: string; filename: string; data: Buffer }): Promise<T> {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  form.append(file.part, new Blob([new Uint8Array(file.data)]), file.filename);
  return (await call(url, token, { method: "POST", body: form })).json() as Promise<T>;
}

export async function postToken(url: string, form: Record<string, string>, basic?: { client_id: string; client_secret: string }): Promise<TokenReply> {
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  if (basic) headers.Authorization = `Basic ${Buffer.from(`${basic.client_id}:${basic.client_secret}`).toString("base64")}`;
  const res = await outbound(url, { method: "POST", headers, body: new URLSearchParams(form) });
  const data = (await res.json().catch(() => ({}))) as TokenReply & { error?: string; error_description?: string };
  if (!res.ok || !data.access_token) throw new ConnectorError(data.error_description || data.error || "Sign-in failed. Try connecting again.");
  return data;
}

export function toTokens(reply: TokenReply, old?: Tokens): Tokens {
  return {
    access_token: reply.access_token,
    refresh_token: reply.refresh_token ?? old?.refresh_token,
    expires_at: Date.now() + (reply.expires_in ?? DEFAULT_TOKEN_SECONDS) * SECOND_MS,
  };
}

/** Trade a code or refresh token at a driver's token URL, with its client id and secret. */
export function tokenCall(d: Driver, form: Record<string, string>): Promise<TokenReply> {
  return d.basicAuth ? postToken(d.tokenUrl(), form, d.client()) : postToken(d.tokenUrl(), { ...d.client(), ...form });
}
