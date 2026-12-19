import "server-only";
import { planTokenLimit } from "./billing";
import { AsyncLocalStorage } from "node:async_hooks";
import { query, withOrg } from "./db";

// AI tokens used per firm per month, and the monthly limit.
// The firm for each AI call comes from the request (route() sets it) or the job,
// through AsyncLocalStorage, so AI helpers do not need an extra argument.

const store = new AsyncLocalStorage<{ orgId: string }>();

/** Run fn with orgId as the firm that AI calls are counted against. */
export function inOrg<T>(orgId: string, fn: () => Promise<T>): Promise<T> {
  return store.run({ orgId }, fn);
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
  if (!orgId) return;
  const s = await usageSummary(orgId);
  if (s.limit > 0 && s.tokens >= s.limit) {
    throw new LimitError("Your firm has used its AI allowance for this month. An admin can upgrade the plan in Settings → Billing.");
  }
}

/** Add one AI call's tokens to the current firm's count. */
export async function trackUsage(usage: Usage | null | undefined): Promise<void> {
  const orgId = currentOrg();
  if (!orgId || !usage) return;
  const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  const output = usage.output_tokens ?? 0;
  try {
    await withOrg(orgId, (db) =>
      db.query(
        `INSERT INTO ai_usage (org_id, month, input_tokens, output_tokens, calls) VALUES ($1, $2, $3, $4, 1)
         ON CONFLICT (org_id, month) DO UPDATE
           SET input_tokens = ai_usage.input_tokens + EXCLUDED.input_tokens,
               output_tokens = ai_usage.output_tokens + EXCLUDED.output_tokens,
               calls = ai_usage.calls + 1`,
        [orgId, monthKey(new Date()), input, output],
      ),
    );
  } catch (err) {
    console.error("usage tracking failed", err);
  }
}
