import "server-only";
import { isUuid, type Db } from "./db";
import { BAD_REQUEST, HttpError } from "./errors";
import type { RuleResult } from "./playbooks";

// Each time a lawyer applies or skips a suggested playbook edit, the choice is counted for that rule.
// Rules the firm keeps skipping get flagged so someone can fix the playbook.

export type Choice = { ruleId: string; accepted: boolean };
export type RuleStats = { accepted: number; skipped: number };

const MAX_CHOICES = 40;
/** A rule is flagged once it has been skipped this many times and more often than applied. */
export const SKIP_FLAG_AT = 10;

export function choicesInput(value: unknown): Choice[] {
  const list = Array.isArray(value) ? value.slice(0, MAX_CHOICES) : [];
  const choices = list
    .map((c) => (c ?? {}) as Record<string, unknown>)
    .filter((c) => isUuid(c.ruleId) && typeof c.accepted === "boolean")
    .map((c) => ({ ruleId: String(c.ruleId), accepted: c.accepted === true }));
  if (!choices.length) throw new HttpError(BAD_REQUEST, "No choices to save.");
  return choices;
}

/** Save choices. Rules that are not in this playbook are left out. */
export async function recordChoices(
  db: Db,
  orgId: string,
  userId: string,
  playbookId: string,
  documentId: string | null,
  choices: Choice[],
): Promise<number> {
  const r = await db.query(
    `INSERT INTO playbook_choices (org_id, playbook_id, rule_id, document_id, user_id, accepted)
     SELECT $1, $2, c.rule_id, $3, $4, c.accepted
       FROM unnest($5::uuid[], $6::boolean[]) AS c(rule_id, accepted)
       JOIN playbook_rules r ON r.id = c.rule_id AND r.playbook_id = $2`,
    [orgId, playbookId, documentId, userId, choices.map((c) => c.ruleId), choices.map((c) => c.accepted)],
  );
  return r.rowCount ?? 0;
}

export async function ruleStats(db: Db, playbookId: string): Promise<Record<string, RuleStats>> {
  const r = await db.query<{ rule_id: string; accepted: number; skipped: number }>(
    `SELECT rule_id, count(*) FILTER (WHERE accepted)::int AS accepted, count(*) FILTER (WHERE NOT accepted)::int AS skipped
       FROM playbook_choices WHERE playbook_id = $1 GROUP BY rule_id`,
    [playbookId],
  );
  return Object.fromEntries(r.rows.map((x) => [x.rule_id, { accepted: x.accepted, skipped: x.skipped }]));
}

export const usuallySkipped = (s: RuleStats | undefined) => !!s && s.skipped >= SKIP_FLAG_AT && s.skipped > s.accepted;

const share = (s: RuleStats | undefined) => (s && s.accepted + s.skipped > 0 ? s.accepted / (s.accepted + s.skipped) : 0);

/** Rules the firm usually applies come first; rules it usually skips go last. The order is otherwise kept. */
export function sortByChoices(results: RuleResult[], stats: Record<string, RuleStats>): (RuleResult & { usuallySkipped: boolean })[] {
  return results
    .map((r, i) => ({ r, i, s: stats[r.ruleId] }))
    .sort((a, b) => Number(usuallySkipped(a.s)) - Number(usuallySkipped(b.s)) || share(b.s) - share(a.s) || a.i - b.i)
    .map(({ r, s }) => ({ ...r, usuallySkipped: usuallySkipped(s) }));
}
