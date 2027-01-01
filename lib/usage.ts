import "server-only";
import { planTokenLimit } from "./billing";
import { AsyncLocalStorage } from "node:async_hooks";
import { isUuid, query, withOrg } from "./db";
import { firmAiOrProblem, tellKeyBroken, type FirmAi } from "./firm-ai";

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
  /** What kind of work this is, for the AI use page. Worked out from the ids above when it is left out. */
  task?: string;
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
    if (ctx) ctx.ai = await firmAiOrProblem(orgId);
    return fn();
  });
}

/** The current firm's own Anthropic key, when it set one. With `problem` set, it can't be used and no other key may stand in. */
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

/** SQL for the matter a scope's work belongs to. Takes the seven ids from scopeIds() as $1 to $7. */
export const SCOPE_MATTER_SQL = `COALESCE(
        $1::uuid,
        (SELECT COALESCE(c.matter_id, cv.matter_id) FROM chats c LEFT JOIN vaults cv ON cv.id = c.vault_id WHERE c.id = $2::uuid),
        (SELECT v.matter_id FROM vaults v WHERE v.id = $3::uuid),
        (SELECT dv.matter_id FROM documents d JOIN vaults dv ON dv.id = d.vault_id WHERE d.id = $4::uuid),
        (SELECT tv.matter_id FROM review_tables t JOIN vaults tv ON tv.id = t.vault_id WHERE t.id = $5::uuid),
        (SELECT COALESCE(pc.matter_id, pv.matter_id) FROM task_plans tp JOIN chats pc ON pc.id = tp.chat_id LEFT JOIN vaults pv ON pv.id = pc.vault_id WHERE tp.id = $6::uuid),
        (SELECT r.matter_id FROM workflow_runs r WHERE r.id = $7::uuid))`;

/** The ids SCOPE_MATTER_SQL needs, in order. */
export function scopeIds(scope: Scope): (string | null)[] {
  return [scope.matterId, scope.chatId, scope.vaultId, scope.documentId, scope.tableId, scope.planId, scope.runId].map((x) => x ?? null);
}

/** The kind of work a scope is, in the words the AI use page shows. */
export function taskName(scope: Scope): string {
  if (scope.task) return scope.task;
  if (scope.planId) return "Plans";
  if (scope.runId) return "Workflows";
  if (scope.tableId) return "Review tables";
  if (scope.chatId) return "Threads";
  if (scope.documentId) return "File reviews";
  if (scope.vaultId) return "Vault work";
  return scope.matterId ? "Matter work" : "Other";
}

/** The first part of an API path, and which id in the scope the next part is. */
const PATH_IDS: Record<string, keyof Omit<Scope, "task">> = {
  documents: "documentId",
  vaults: "vaultId",
  matters: "matterId",
  chats: "chatId",
  "review-tables": "tableId",
};

/** What a request is about, from its address: /api/documents/<id>/terms is about that file. */
export function scopeOfPath(pathname: string): Scope {
  const [, api, kind, id] = pathname.split("/");
  const key = api === "api" ? PATH_IDS[kind] : undefined;
  return key && isUuid(id) ? { [key]: id } : {};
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

/** `tokens` count against Whitlock's allowance. `ownKeyTokens` ran on the firm's own key and don't. */
export type UsageSummary = { month: string; tokens: number; ownKeyTokens: number; calls: number; limit: number };

export async function usageSummary(orgId: string): Promise<UsageSummary> {
  const month = monthKey(new Date());
  const row = await withOrg(orgId, async (db) => {
    const r = await db.query<{ tokens: string; own: string; calls: number }>(
      "SELECT input_tokens + output_tokens - own_key_tokens AS tokens, own_key_tokens AS own, calls FROM ai_usage WHERE month = $1",
      [month],
    );
    return r.rows[0];
  });
  return { month, tokens: Number(row?.tokens ?? 0), ownKeyTokens: Number(row?.own ?? 0), calls: row?.calls ?? 0, limit: await monthlyLimit(orgId) };
}

/** Throw LimitError when the current firm has used its tokens for this month, or its own key can't be used. */
export async function guardUsage(): Promise<void> {
  const orgId = currentOrg();
  const own = currentFirmAi();
  if (orgId && own?.problem) {
    await tellKeyBroken(orgId, own);
    throw new LimitError(own.problem);
  }
  // A firm with its own key pays Anthropic directly, so Whitlock's allowance does not apply.
  if (!orgId || own) return;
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
        `INSERT INTO ai_usage (org_id, month, input_tokens, output_tokens, calls, own_key_tokens) VALUES ($1, $2, $3, $4, 1, $5)
         ON CONFLICT (org_id, month) DO UPDATE
           SET input_tokens = ai_usage.input_tokens + EXCLUDED.input_tokens,
               output_tokens = ai_usage.output_tokens + EXCLUDED.output_tokens,
               calls = ai_usage.calls + 1,
               own_key_tokens = ai_usage.own_key_tokens + EXCLUDED.own_key_tokens`,
        [orgId, month, input, output, currentFirmAi() ? input + output : 0],
      );
      const scope = currentScope();
      await db.query(
        `INSERT INTO ai_calls (matter_id, org_id, user_id, task, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens)
         SELECT (SELECT m.id FROM matters m WHERE m.id = ${SCOPE_MATTER_SQL}), $8, $9, $10, $11, $12, $13, $14`,
        [...scopeIds(scope), orgId, userId, taskName(scope), usage.input_tokens ?? 0, output, usage.cache_read_input_tokens ?? 0, usage.cache_creation_input_tokens ?? 0],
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
