// Encrypt connector tokens with AES-256-GCM. The key (CONNECTOR_KEY, 64 hex
// characters) lives in the server's environment, never in the database.
import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = "v1";

function key(): Buffer | null {
  const hex = process.env.CONNECTOR_KEY ?? "";
  const buf = Buffer.from(hex, "hex");
  return buf.length === KEY_BYTES ? buf : null;
}

export function secretsReady(): boolean {
  return key() !== null;
}

/** Encrypt a value. The result is "v1.<iv>.<tag>.<ciphertext>", each part base64url. */
export function seal(value: unknown): string {
  const k = key();
  if (!k) throw new Error("CONNECTOR_KEY is not set (64 hex characters).");
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, k, iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

/** Decrypt a value made by seal(). Throws if it was changed or the key is wrong. */
export function open<T>(sealed: string): T {
  const k = key();
  if (!k) throw new Error("CONNECTOR_KEY is not set (64 hex characters).");
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== VERSION || !iv || !tag || !body) throw new Error("Unknown token format.");
  const decipher = crypto.createDecipheriv(ALGORITHM, k, Buffer.from(iv, "base64url"), { authTagLength: TAG_BYTES });
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const text = Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
  return JSON.parse(text) as T;
}
