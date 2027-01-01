import "server-only";
import { isUuid, type Db } from "./db";
import type { OrgContext } from "./auth";
import { isAdmin } from "./roles";
import { BAD_REQUEST, FORBIDDEN, HttpError, notFound, str } from "./errors";
import type { PlannedEdit } from "./redline";

// A playbook is a firm's standard position on each clause of one contract type.

export type Rule = { id?: string; clause: string; preferred: string; fallback: string; never: string; sample: string };

export type PlaybookSummary = {
  id: string;
  name: string;
  contract_type: string;
  description: string;
  created_by: string | null;
  author: string | null;
  updated_at: Date;
  rule_count: number;
  editors: string[];
};

export type Playbook = PlaybookSummary & { rules: Rule[] };

export const MAX_RULES = 40;
const NAME_MAX = 120;
const TYPE_MAX = 80;
const DESC_MAX = 1000;
const CLAUSE_MAX = 120;
const POSITION_MAX = 2000;
const SAMPLE_MAX = 4000;
const MAX_EDITORS = 50;

const SUMMARY_SQL = `SELECT p.id, p.name, p.contract_type, p.description, p.created_by, p.editors, u.name AS author, p.updated_at,
         (SELECT count(*)::int FROM playbook_rules r WHERE r.playbook_id = p.id) AS rule_count
    FROM playbooks p LEFT JOIN users u ON u.id = p.created_by`;

export async function listPlaybooks(db: Db): Promise<PlaybookSummary[]> {
  return (await db.query<PlaybookSummary>(`${SUMMARY_SQL} ORDER BY lower(p.name)`)).rows;
}

export async function getPlaybook(db: Db, id: string): Promise<Playbook | null> {
  const pb = (await db.query<PlaybookSummary>(`${SUMMARY_SQL} WHERE p.id = $1`, [id])).rows[0];
  if (!pb) return null;
  const rules = await db.query<Rule>(
    "SELECT id, clause, preferred, fallback, never, sample FROM playbook_rules WHERE playbook_id = $1 ORDER BY position, clause",
    [id],
  );
  return { ...pb, rules: rules.rows };
}

/** Owners and admins, the author, and the people the author picked can change a playbook. */
export function canEditPlaybook(ctx: OrgContext, pb: { created_by: string | null; editors: string[] }): boolean {
  return isAdmin(ctx.role) || (pb.created_by !== null && pb.created_by === ctx.user.id) || pb.editors.includes(ctx.user.id);
}

export async function requirePlaybook(db: Db, ctx: OrgContext, id: string, need: "see" | "edit"): Promise<Playbook> {
  const pb = await getPlaybook(db, id);
  if (!pb) throw notFound("Playbook");
  if (need === "edit" && !canEditPlaybook(ctx, pb)) throw new HttpError(FORBIDDEN, "Only an admin, the author or a chosen editor can change this playbook.");
  return pb;
}

function ruleInput(value: unknown): Rule {
  const r = (value ?? {}) as Record<string, unknown>;
  return {
    ...(isUuid(r.id) ? { id: r.id } : {}),
    clause: str(r.clause, "Clause", CLAUSE_MAX),
    preferred: str(r.preferred, "Preferred position", POSITION_MAX, false),
    fallback: str(r.fallback, "Fallback position", POSITION_MAX, false),
    never: str(r.never, "Never OK", POSITION_MAX, false),
    sample: str(r.sample, "Sample wording", SAMPLE_MAX, false),
  };
}

export type PlaybookInput = { name: string; contractType: string; description: string; rules: Rule[]; editors: string[] };

export function playbookInput(body: Record<string, unknown>): PlaybookInput {
  const list = Array.isArray(body.rules) ? body.rules : [];
  if (!list.length) throw new HttpError(BAD_REQUEST, "A playbook needs at least one rule.");
  if (list.length > MAX_RULES) throw new HttpError(BAD_REQUEST, `A playbook can have at most ${MAX_RULES} rules.`);
  const rules = list.map(ruleInput);
  if (rules.some((r) => !r.preferred && !r.fallback && !r.never)) {
    throw new HttpError(BAD_REQUEST, "Each rule needs a preferred position, a fallback or what is never OK.");
  }
  const editors = Array.isArray(body.editors) ? body.editors.filter((e): e is string => typeof e === "string").slice(0, MAX_EDITORS) : [];
  return {
    name: str(body.name, "Name", NAME_MAX),
    contractType: str(body.contractType, "Contract type", TYPE_MAX, false),
    description: str(body.description, "Description", DESC_MAX, false),
    rules,
    editors,
  };
}

/** Keeps only editors who are members of this firm. */
async function firmMembers(db: Db, orgId: string, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const r = await db.query<{ user_id: string }>("SELECT user_id FROM memberships WHERE org_id = $1 AND user_id = ANY($2::uuid[])", [orgId, ids.filter(isUuid)]);
  return r.rows.map((x) => x.user_id);
}

/** Rules keep their ids across edits, so the counts of accepted and skipped edits stay with them. */
async function writeRules(db: Db, orgId: string, playbookId: string, rules: Rule[]): Promise<void> {
  const keep = rules.map((r) => r.id).filter((id): id is string => !!id);
  await db.query("DELETE FROM playbook_rules WHERE playbook_id = $1 AND NOT (id = ANY($2::uuid[]))", [playbookId, keep]);
  await Promise.all(
    rules.map(async (r, i) => {
      const values = [orgId, playbookId, i, r.clause, r.preferred, r.fallback, r.never, r.sample];
      const updated = r.id
        ? await db.query(
            "UPDATE playbook_rules SET position = $3, clause = $4, preferred = $5, fallback = $6, never = $7, sample = $8 WHERE org_id = $1 AND playbook_id = $2 AND id = $9",
            [...values, r.id],
          )
        : null;
      if (updated?.rowCount) return;
      await db.query(
        "INSERT INTO playbook_rules (org_id, playbook_id, position, clause, preferred, fallback, never, sample) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        values,
      );
    }),
  );
}

export async function createPlaybook(db: Db, orgId: string, userId: string, input: PlaybookInput): Promise<string> {
  const editors = await firmMembers(db, orgId, input.editors);
  const r = await db.query<{ id: string }>(
    "INSERT INTO playbooks (org_id, name, contract_type, description, editors, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [orgId, input.name, input.contractType, input.description, editors, userId],
  );
  await writeRules(db, orgId, r.rows[0].id, input.rules);
  return r.rows[0].id;
}

export async function updatePlaybook(db: Db, orgId: string, id: string, input: PlaybookInput): Promise<void> {
  const editors = await firmMembers(db, orgId, input.editors);
  await db.query("UPDATE playbooks SET name = $2, contract_type = $3, description = $4, editors = $5, updated_at = now() WHERE id = $1", [
    id,
    input.name,
    input.contractType,
    input.description,
    editors,
  ]);
  await writeRules(db, orgId, id, input.rules);
}

// ---------------------------------------------------------------------------
// Reviews of one document against a playbook
// ---------------------------------------------------------------------------

export const STATUSES = ["meets", "fallback", "fails", "missing"] as const;
/** What a result can say. "unchecked" means Whitlock could not check the rule, so a person must. The AI never picks it. */
export const RESULT_STATUSES = [...STATUSES, "unchecked"] as const;
export type RuleStatus = (typeof RESULT_STATUSES)[number];

export type RuleResult = {
  ruleId: string;
  clause: string;
  status: RuleStatus;
  quote: string;
  reason: string;
  /** A suggested change that brings the clause in line, or null. `found` is false when it can't be placed in the document, and `why` says why. */
  edit: PlannedEdit | null;
};

export async function saveReview(
  db: Db,
  orgId: string,
  userId: string,
  pb: { id: string; name: string },
  documentId: string,
  results: RuleResult[],
): Promise<string> {
  const r = await db.query<{ id: string }>(
    "INSERT INTO playbook_reviews (org_id, playbook_id, playbook, document_id, created_by, results) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [orgId, pb.id, pb.name, documentId, userId, JSON.stringify(results)],
  );
  return r.rows[0].id;
}

export type ReviewRow = { id: string; playbook_id: string | null; playbook: string; created_at: Date; author: string | null; results: RuleResult[] };

const RECENT_REVIEWS = 5;

export async function latestReviews(db: Db, documentId: string, limit = RECENT_REVIEWS): Promise<ReviewRow[]> {
  const r = await db.query<ReviewRow>(
    `SELECT r.id, r.playbook_id, r.playbook, r.created_at, u.name AS author, r.results
       FROM playbook_reviews r LEFT JOIN users u ON u.id = r.created_by
      WHERE r.document_id = $1 ORDER BY r.created_at DESC LIMIT $2`,
    [documentId, limit],
  );
  return r.rows;
}

/** The question a review table column asks to check one rule. */
export function ruleQuestion(rule: Rule): string {
  const parts = [
    `Check the "${rule.clause}" clause against the firm's playbook.`,
    rule.preferred && `Preferred position: ${rule.preferred}`,
    rule.fallback && `Acceptable fallback: ${rule.fallback}`,
    rule.never && `Never acceptable: ${rule.never}`,
    "Say Meets if it matches the preferred position, Fallback if it matches the fallback, Fails if it is worse, or Missing if there is no such clause.",
  ];
  return parts.filter(Boolean).join("\n");
}
