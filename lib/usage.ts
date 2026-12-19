import "server-only";
import { planTokenLimit } from "./billing";
import { AsyncLocalStorage } from "node:async_hooks";
import { query, withOrg } from "./db";
import { firmAi, type FirmAi } from "./firm-ai";

// AI tokens used per firm per month, and the monthly limit.
// The firm for each AI call comes from the request (route() sets it) or the job,
// through AsyncLocalStorage, so AI helpers do not need an extra argument.

type Tally = { tokens: number };
/** What the work is about, so AI prompts can use the matter's side. Looked up only when a prompt needs it. */
export type Scope = {
  matterId?: string | null;
  vaultId?: string | null;
  documentId?: string | null;
  chatId?: string | null;
  tableId?: string | null;
  planId?: string | null;
  runId?: string | null;
};
type Ctx = { orgId: string; userId: string | null; tally?: Tally; scope?: Scope; ai?: FirmAi | null };
const store = new AsyncLocalStorage<Ctx>();

/**
 * Run fn with orgId as the firm (and userId as the person) that AI calls are counted against.
 * Also loads the firm's own Anthropic key, if it set one, for claude() to use.
 */
export function inOrg<T>(orgId: string, fn: () => Promise<T>, userId: string | null = null): Promise<T> {
  return store.run({ orgId, userId }, async () => {
    const ctx = store.getStore();
    if (ctx) ctx.ai = await loadFirmAi(orgId);
    return fn();
  });
}

async function loadFirmAi(orgId: string): Promise<FirmAi | null> {
  try {
    return await firmAi(orgId);
  } catch (err) {
    console.error("could not load the firm's AI key", err);
    return null;
  }
}

/** The current firm's own Anthropic key, when it set one. */
export function currentFirmAi(): FirmAi | null {
  return store.getStore()?.ai ?? null;
}

/** Run fn with a matter, Vault, file or thread as what the work is about. */
export function inScope<T>(scope: Scope, fn: () => Promise<T>): Promise<T> {
  const now = store.getStore();
  if (!now) return fn();
  return store.run({ ...now, scope: { ...now.scope, ...scope } }, fn);
}

export function currentScope(): Scope {
  return store.getStore()?.scope ?? {};
}

/** Run fn and also count the tokens its AI calls use, for one task's running cost. */
export async function withTally<T>(fn: () => Promise<T>): Promise<{ result: T; tokens: number }> {
  const tally: Tally = { tokens: 0 };
  const now = store.getStore();
  const result = await store.run({ orgId: now?.orgId ?? "", userId: now?.userId ?? null, tally, scope: now?.scope, ai: now?.ai }, fn);
  return { result, tokens: tally.tokens };
}

export function currentUser(): string | null {
  return store.getStore()?.userId ?? null;
}

export function currentOrg(): string | null {
  return store.getStore()?.orgId ?? null;
}

export class LimitError extends Error {}

type Usage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/** The first day of this month, as yyyy-mm-dd (UTC). */
export function monthKey(now: Date): string {
  return `${now.toISOString().slice(0, "yyyy-mm".length)}-01`;
}

/** Tokens a firm may use each month. 0 means no limit. */
export async function monthlyLimit(orgId: string): Promise<number> {
  const fromPlan = await planTokenLimit(orgId);
  if (fromPlan !== null) return fromPlan;
  const rows = await query<{ limit: string | null }>("SELECT settings->>'ai_token_limit' AS limit FROM organizations WHERE id = $1", [orgId]);
  const own = Number(rows[0]?.limit ?? NaN);
  if (Number.isFinite(own) && own >= 0) return own;
  return Number(process.env.AI_MONTHLY_TOKEN_LIMIT ?? 0) || 0;
}

export type UsageSummary = { month: string; tokens: number; calls: number; limit: number };

export async function usageSummary(orgId: string): Promise<UsageSummary> {
  const month = monthKey(new Date());
  const row = await withOrg(orgId, async (db) => {
    const r = await db.query<{ tokens: string; calls: number }>(
      "SELECT input_tokens + output_tokens AS tokens, calls FROM ai_usage WHERE month = $1",
      [month],
    );
    return r.rows[0];
  });
  return { month, tokens: Number(row?.tokens ?? 0), calls: row?.calls ?? 0, limit: await monthlyLimit(orgId) };
}

/** Throw LimitError when the current firm has used its tokens for this month. */
export async function guardUsage(): Promise<void> {
  const orgId = currentOrg();
  // A firm with its own key pays Anthropic directly, so Whitlock's allowance does not apply.
  if (!orgId || currentFirmAi()) return;
  const s = await usageSummary(orgId);
  if (s.limit > 0 && s.tokens >= s.limit) {
    throw new LimitError("Your firm has used its AI allowance for this month. An admin can upgrade the plan in Settings → Billing.");
  }
}

/** Add one AI call's tokens to the current firm's count. */
export async function trackUsage(usage: Usage | null | undefined): Promise<void> {
  const orgId = currentOrg();
  const userId = currentUser();
  if (!orgId || !usage) return;
  const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  const output = usage.output_tokens ?? 0;
  const tally = store.getStore()?.tally;
  if (tally) tally.tokens += input + output;
  try {
    await withOrg(orgId, async (db) => {
      const month = monthKey(new Date());
      await db.query(
        `INSERT INTO ai_usage (org_id, month, input_tokens, output_tokens, calls) VALUES ($1, $2, $3, $4, 1)
         ON CONFLICT (org_id, month) DO UPDATE
           SET input_tokens = ai_usage.input_tokens + EXCLUDED.input_tokens,
               output_tokens = ai_usage.output_tokens + EXCLUDED.output_tokens,
               calls = ai_usage.calls + 1`,
        [orgId, month, input, output],
      );
      if (!userId) return;
      await db.query(
        `INSERT INTO ai_usage_users (org_id, user_id, month, input_tokens, output_tokens, calls) VALUES ($1, $2, $3, $4, $5, 1)
         ON CONFLICT (org_id, user_id, month) DO UPDATE
           SET input_tokens = ai_usage_users.input_tokens + EXCLUDED.input_tokens,
               output_tokens = ai_usage_users.output_tokens + EXCLUDED.output_tokens,
               calls = ai_usage_users.calls + 1`,
        [orgId, userId, month, input, output],
      );
    });
  } catch (err) {
    console.error("usage tracking failed", err);
  }
}

export type PersonUsage = { user_id: string; name: string; email: string; tokens: number; calls: number; uploads: number };

/** AI use and uploads per member for this month, busiest first. */
export async function usageByPerson(orgId: string): Promise<PersonUsage[]> {
  const month = monthKey(new Date());
  const rows = await withOrg(orgId, async (db) =>
    (
      await db.query<{ user_id: string; name: string; email: string; tokens: string; calls: number; uploads: string }>(
        `SELECT u.id AS user_id, u.name, u.email,
                coalesce(a.input_tokens + a.output_tokens, 0) AS tokens, coalesce(a.calls, 0) AS calls,
                (SELECT count(*) FROM documents d WHERE d.created_by = u.id AND d.created_at >= $2::date) AS uploads
           FROM memberships m JOIN users u ON u.id = m.user_id
           LEFT JOIN ai_usage_users a ON a.user_id = u.id AND a.month = $2::date
          WHERE m.org_id = $1`,
        [orgId, month],
      )
    ).rows,
  );
  return rows
    .map((r) => ({ ...r, tokens: Number(r.tokens), uploads: Number(r.uploads) }))
    .sort((a, b) => b.tokens - a.tokens || b.uploads - a.uploads || a.name.localeCompare(b.name));
}
