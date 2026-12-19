import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { withOrg, type Db } from "./db";
import { HttpError, BAD_REQUEST } from "./errors";
import { open, seal, secretsReady } from "./secretbox";

// A firm's own Anthropic API key. With one, the firm's AI calls go to its own Anthropic account
// and Anthropic bills the firm directly, so Whitlock's monthly AI allowance does not apply.
// The firm can also say its Anthropic organization has zero data retention.
// The key is sealed with CONNECTOR_KEY and is never sent back to the browser: only its last 4 characters.

export type FirmAi = { key: string; zdr: boolean };
export type FirmAiView = { own: boolean; hint: string; zdr: boolean; setAt: string | null; serverKey: boolean; serverZdr: boolean };

const HINT_CHARS = 4;
const KEY_MIN = 20;
const KEY_MAX = 300;
const KEY_PREFIX = "sk-ant-";

/** Whitlock's own Anthropic organization has zero data retention (set by the operator). */
export const serverZdr = () => process.env.ANTHROPIC_ZDR === "on";

async function readKey(db: Db): Promise<FirmAi | null> {
  const r = await db.query<{ sealed: string; zdr: boolean }>("SELECT sealed, zdr FROM firm_ai_keys");
  const row = r.rows[0];
  if (!row) return null;
  try {
    return { key: open<string>(row.sealed), zdr: row.zdr };
  } catch (err) {
    console.error("firm AI key could not be opened", err);
    return null;
  }
}

/**
 * The firm's own key, if it set one. Read on each request (one row by primary key), so a change
 * reaches every page, route and job at once.
 */
export async function firmAi(orgId: string): Promise<FirmAi | null> {
  return withOrg(orgId, readKey);
}

/** "claude" when the server or the firm has a key, for pages that show whether AI is on. */
export async function firmAiMode(orgId: string): Promise<"claude" | "demo"> {
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return (await firmAi(orgId)) ? "claude" : "demo";
}

export async function firmAiView(orgId: string): Promise<FirmAiView> {
  const row = await withOrg(orgId, async (db) => (await db.query<{ hint: string; zdr: boolean; set_at: Date }>("SELECT hint, zdr, set_at FROM firm_ai_keys")).rows[0]);
  return {
    own: Boolean(row),
    hint: row?.hint ?? "",
    zdr: row?.zdr ?? false,
    setAt: row ? row.set_at.toISOString() : null,
    serverKey: Boolean(process.env.ANTHROPIC_API_KEY),
    serverZdr: serverZdr(),
  };
}

/** Ask Anthropic whether the key works, with the smallest call there is (list one model). */
async function checkKey(key: string): Promise<void> {
  try {
    await new Anthropic({ apiKey: key, maxRetries: 0 }).models.list({ limit: 1 });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) throw new HttpError(BAD_REQUEST, "Anthropic did not accept this key.");
    throw new HttpError(BAD_REQUEST, "Could not reach Anthropic to check the key. Try again.");
  }
}

/** Save the firm's key (checked with Anthropic first), or only change the zero retention setting. */
export async function setFirmAi(orgId: string, userId: string, input: { key?: string; zdr: boolean }): Promise<FirmAiView> {
  const key = (input.key ?? "").trim();
  if (key) {
    if (!key.startsWith(KEY_PREFIX) || key.length < KEY_MIN || key.length > KEY_MAX) throw new HttpError(BAD_REQUEST, `An Anthropic API key starts with "${KEY_PREFIX}".`);
    if (!secretsReady()) throw new HttpError(BAD_REQUEST, "The server cannot store keys yet (CONNECTOR_KEY is not set).");
    await checkKey(key);
  }
  await withOrg(orgId, async (db) => {
    if (key) {
      await db.query(
        `INSERT INTO firm_ai_keys (org_id, sealed, hint, zdr, set_by) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (org_id) DO UPDATE SET sealed = $2, hint = $3, zdr = $4, set_by = $5, set_at = now()`,
        [orgId, seal(key), key.slice(-HINT_CHARS), input.zdr, userId],
      );
      return;
    }
    const r = await db.query("UPDATE firm_ai_keys SET zdr = $1 WHERE org_id = $2", [input.zdr, orgId]);
    if (!r.rowCount) throw new HttpError(BAD_REQUEST, "Add your firm's Anthropic key first.");
  });
  return firmAiView(orgId);
}

export async function removeFirmAi(orgId: string): Promise<FirmAiView> {
  await withOrg(orgId, (db) => db.query("DELETE FROM firm_ai_keys WHERE org_id = $1", [orgId]));
  return firmAiView(orgId);
}
