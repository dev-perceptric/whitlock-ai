import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { withOrg, type Db } from "./db";
import { HttpError, BAD_REQUEST } from "./errors";
import { notify } from "./notifications";
import { open, seal, secretsReady } from "./secretbox";

// A firm's own Anthropic API key. With one, the firm's AI calls go to its own Anthropic account
// and Anthropic bills the firm directly, so Whitlock's monthly AI allowance does not apply.
// The firm can also say its Anthropic organization has zero data retention.
// The key is sealed with CONNECTOR_KEY and is never sent back to the browser: only its last 4 characters.

// A key that can't be opened turns AI off for the firm. Its work never moves to Whitlock's key on its own,
// because the firm chose whose account its text goes to.

/** `problem` is set when the firm's key can't be used, and says why in words for the person. */
export type FirmAi = { key: string; zdr: boolean; problem?: string };
export type FirmAiView = { own: boolean; broken: boolean; hint: string; zdr: boolean; setAt: string | null; serverKey: boolean; serverZdr: boolean };

const HINT_CHARS = 4;
const KEY_MIN = 20;
const KEY_MAX = 300;
const KEY_PREFIX = "sk-ant-";

const KEY_BROKEN = "Your firm's own AI key can't be opened, so AI is off for now. A firm owner can add the key again in Settings, AI.";
const KEY_UNREAD = "We couldn't check your firm's AI key just now. Try again in a minute.";
const TELL_EVERY_HOURS = 24;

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
    return { key: "", zdr: row.zdr, problem: KEY_BROKEN };
  }
}

/**
 * The firm's own key, if it set one. Read on each request (one row by primary key), so a change
 * reaches every page, route and job at once.
 */
export async function firmAi(orgId: string): Promise<FirmAi | null> {
  return withOrg(orgId, readKey);
}

/** The firm's own key for its AI calls. When it can't be read at all, AI waits rather than use another key. */
export async function firmAiOrProblem(orgId: string): Promise<FirmAi | null> {
  try {
    return await firmAi(orgId);
  } catch (err) {
    console.error("could not load the firm's AI key", err);
    return { key: "", zdr: false, problem: KEY_UNREAD };
  }
}

/** Tell the firm's owners that their key can't be opened, at most once a day each. */
export async function tellKeyBroken(orgId: string, ai: FirmAi): Promise<void> {
  if (ai.problem !== KEY_BROKEN) return;
  try {
    await withOrg(orgId, async (db) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`ai_key:${orgId}`]);
      const r = await db.query<{ user_id: string }>(
        `SELECT m.user_id FROM memberships m WHERE m.org_id = $1 AND m.role = 'owner'
            AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.user_id = m.user_id AND n.kind = 'ai_key' AND n.created_at > now() - make_interval(hours => $2))`,
        [orgId, TELL_EVERY_HOURS],
      );
      await notify(
        db,
        orgId,
        r.rows.map((x) => x.user_id),
        { kind: "ai_key", title: "AI is off: your firm's key can't be opened", body: "Paste your Anthropic key again in Settings, AI. Or stop using it, and AI runs on Whitlock's key.", link: "/settings#ai" },
        process.env.APP_URL ?? "",
      );
    });
  } catch (err) {
    console.error("could not tell the owners about the AI key", err);
  }
}

/** "claude" when the server or the firm has a key, for pages that show whether AI is on. */
export async function firmAiMode(orgId: string): Promise<"claude" | "demo"> {
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  return (await firmAi(orgId)) ? "claude" : "demo";
}

export async function firmAiView(orgId: string): Promise<FirmAiView> {
  const { row, ai } = await withOrg(orgId, async (db) => ({
    row: (await db.query<{ hint: string; zdr: boolean; set_at: Date }>("SELECT hint, zdr, set_at FROM firm_ai_keys")).rows[0],
    ai: await readKey(db),
  }));
  return {
    own: Boolean(row),
    broken: Boolean(ai?.problem),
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
