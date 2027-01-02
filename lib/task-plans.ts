import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { aiMode, AiError, checkStop, claude, effortFor, escapeAttr, FALLBACK_BETA, friendly, MODEL, type ChatMode, type Source, type Speed } from "./ai";
import { placeName } from "./sections";
import { demoResearch, runAgent, storedSources, type AgentStep } from "./agent";
import { canSeeVault } from "./access";
import { goodQuotes } from "./chat-answer";
import { endRun, startRun } from "./chat-runs";
import { citedOnly, getChat, getSharedChat, questionNotes, type AskExtra } from "./chats";
import { threadFiles } from "./chat-files";
import { askText, type AnswerNotes, type ChatFile } from "./chat-answer";
import { inReachSql } from "./vaults";
import { enqueue } from "./jobs";
import { guardUsage, inOrg, trackUsage, usageSummary, withTally } from "./usage";
import { notify } from "./notifications";
import { BAD_REQUEST, HttpError, notFound } from "./errors";
import { NO_SOURCES, pickSources, type OutsideSources } from "./sources";
import { buildDdTable, DD_STEPS, saveMemo } from "./dd-memo";
import { withFirm } from "./firm-profile";

// Plan mode. A big task gets a numbered plan first. The person edits it and
// approves it; nothing runs before that. The approved plan runs as a background
// job, one step at a time. Each step keeps notes: files read, facts found and
// open questions. The last step writes the answer into the thread.

export const MAX_STEPS = 10;
const MIN_STEPS = 1;
const MAX_TITLE = 200;
const MAX_DETAIL = 1000;
const MAX_FILES_IN_PROMPT = 60;
const MAX_CITES_PER_LINE = 5;
const MAX_LIST_LINES = 40;
const MAX_FACTS_PER_STEP = 8;
const MAX_NOTE_CHARS = 400;
const DEMO_SNIPPET = 160;
const PLAN_TOKENS = 3000;
const SUMMARY_CHARS = 200;
const CONFLICT = 409;
const FEWEST_DRAFTED = 3;
const ROOM_FOR_EDITS = 2;
const BULLET = 2;

export type PlanAction = "agent" | "list" | "table" | "memo";
export type StepStatus = "todo" | "running" | "done" | "failed";
export type PlanStep = { title: string; detail: string; action: PlanAction; status: StepStatus; output: string; tokens: number; /** Quoted wording that is in none of the sources. */ badQuotes?: string[] };
export type PlanStatus = "draft" | "queued" | "running" | "stopping" | "stopped" | "done" | "failed";
export type PlanNotes = { files: string[]; facts: { step: number; text: string }[]; questions: string[] };

export type PlanRow = {
  id: string;
  chat_id: string;
  user_id: string | null;
  message_id: string | null;
  kind: "custom" | "dd_memo";
  question: string;
  steps: PlanStep[];
  status: PlanStatus;
  current: number;
  notes: PlanNotes;
  sources: Source[];
  agent_steps: AgentStep[];
  outside: OutsideSources;
  speed: Speed;
  tokens: string;
  table_id: string | null;
  memo_id: string | null;
  answer_id: string | null;
  error: string | null;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
};

const ACTIONS: PlanAction[] = ["agent", "list", "table", "memo"];
const ACTIVE: PlanStatus[] = ["queued", "running", "stopping"];
export const isActive = (s: PlanStatus) => ACTIVE.includes(s);

const newStep = (s: { title: string; detail?: string; action?: PlanAction }): PlanStep => ({
  title: s.title.slice(0, MAX_TITLE),
  detail: (s.detail ?? "").slice(0, MAX_DETAIL),
  action: s.action ?? "agent",
  status: "todo",
  output: "",
  tokens: 0,
});

/** Read edited steps from a request. Titles are required; an unknown action becomes a plain research step. */
export function parseSteps(value: unknown): PlanStep[] {
  if (!Array.isArray(value)) throw new HttpError(BAD_REQUEST, "Steps must be a list.");
  const steps = value.map((v) => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim() : "";
    const action = ACTIONS.find((a) => a === o.action) ?? "agent";
    return newStep({ title, detail: typeof o.detail === "string" ? o.detail.trim() : "", action });
  });
  if (steps.length < MIN_STEPS || steps.length > MAX_STEPS) throw new HttpError(BAD_REQUEST, `A plan needs 1 to ${MAX_STEPS} steps.`);
  if (steps.some((s) => !s.title)) throw new HttpError(BAD_REQUEST, "Every step needs a title.");
  return steps;
}

/** Turn off any outside source the firm has switched off. */
export const allowedOnly = (want: OutsideSources, allowed: OutsideSources): OutsideSources =>
  pickSources(Object.fromEntries(Object.entries(want).map(([k, v]) => [k, v && allowed[k as keyof OutsideSources]])));

// ---------------------------------------------------------------------------
// Writing the plan
// ---------------------------------------------------------------------------

const PlanSchema = z.object({
  steps: z.array(z.object({ title: z.string(), detail: z.string() })),
});

function demoPlan(question: string, vault: { name: string } | null): PlanStep[] {
  return [
    ...(vault ? [newStep({ title: `List the files in ${vault.name}`, detail: "See what is there and group it by type.", action: "list" })] : []),
    newStep({ title: "Search the files for the key terms", detail: question }),
    newStep({ title: "Check for anything that cuts the other way", detail: "Look for exceptions, carve-outs and terms that conflict." }),
    newStep({ title: "Write the answer with citations", detail: "Answer the question and cite each point." }),
  ];
}

async function filesIn(db: Db, vaultId: string | null, attached: ChatFile[] = []): Promise<{ filename: string; doc_type: string }[]> {
  const r = await db.query<{ filename: string; doc_type: string }>(
    `SELECT filename, doc_type FROM documents WHERE ${inReachSql("vault_id", "id")} AND status = 'ready' ORDER BY filename`,
    [vaultId, attached.map((f) => f.id)],
  );
  return r.rows;
}

async function draftSteps(orgId: string, question: string, vault: { id: string; name: string } | null, attached: ChatFile[], outside: OutsideSources, speed: Speed, signal: AbortSignal): Promise<PlanStep[]> {
  if (aiMode() === "demo") return demoPlan(question, vault);
  const files = vault ? await withOrg(orgId, (db) => filesIn(db, vault.id)) : [];
  const have = [
    vault ? `the Vault "${vault.name}" with ${files.length} files: ${files.slice(0, MAX_FILES_IN_PROMPT).map((f) => f.filename).join("; ")}` : "",
    attached.length ? `files the user attached: ${attached.map((f) => f.name).join("; ")}` : "",
    outside.web ? "web search" : "",
    outside.edgar ? "SEC filings" : "",
    outside.caselaw ? "US case law" : "",
    outside.eulaw ? "EU law" : "",
    outside.statutes ? "the US Code and CFR" : "",
  ].filter(Boolean);
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: PLAN_TOKENS,
      output_config: { effort: effortFor(speed), format: betaZodOutputFormat(PlanSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You plan legal research and drafting tasks for a lawyer, who will read and edit the plan before it runs. " +
        `Write ${FEWEST_DRAFTED} to ${MAX_STEPS - ROOM_FOR_EDITS} short steps. Each step has a plain title and one or two sentences of detail: which files or sources to read and what to look for. ` +
        "The last step always writes the final answer or document. Use plain words."),
      messages: [{ role: "user", content: `<task>${escapeAttr(question)}</task>\n\nAvailable: ${have.join("; ") || "general knowledge only"}.` }],
    }, { signal });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const steps = (res.parsed_output?.steps ?? []).filter((s) => s.title.trim()).slice(0, MAX_STEPS);
    if (!steps.length) throw new AiError("The AI did not return a plan. Try again.");
    return steps.map((s) => newStep(s));
  } catch (err) {
    friendly(err);
  }
}

const PLAN_COLUMNS = `id, chat_id, user_id, message_id, kind, question, steps, status, current, notes, sources, agent_steps, outside, speed,
  tokens, table_id, memo_id, answer_id, error, created_at, started_at, finished_at`;

async function insertPlan(
  db: Db,
  orgId: string,
  userId: string,
  chatId: string,
  p: { question: string; kind: PlanRow["kind"]; steps: PlanStep[]; outside: OutsideSources; speed: Speed; mode: ChatMode; notes?: AnswerNotes },
): Promise<PlanRow> {
  const msg = await db.query<{ id: string }>("INSERT INTO messages (org_id, chat_id, role, content, mode, notes) VALUES ($1, $2, 'user', $3, $4, $5) RETURNING id", [orgId, chatId, p.question, p.mode, JSON.stringify(p.notes ?? {})]);
  const r = await db.query<PlanRow>(
    `INSERT INTO task_plans (org_id, chat_id, user_id, message_id, kind, question, steps, outside, speed)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${PLAN_COLUMNS}`,
    [orgId, chatId, userId, msg.rows[0].id, p.kind, p.question, JSON.stringify(p.steps), JSON.stringify(p.outside), p.speed],
  );
  await db.query("UPDATE chats SET updated_at = now() WHERE id = $1", [chatId]);
  await audit(db, orgId, userId, "plan.drafted", p.question.slice(0, SUMMARY_CHARS), { planId: r.rows[0].id, chatId, steps: p.steps.length, kind: p.kind });
  return r.rows[0];
}

/** Write a plan for a question in the user's own thread. Nothing runs yet. */
export async function createPlan(
  orgId: string,
  userId: string,
  chatId: string,
  question: string,
  opts: { mode: ChatMode; outside: OutsideSources; speed: Speed; allowed: OutsideSources } & AskExtra,
): Promise<PlanRow> {
  const data = await getChat(orgId, userId, chatId);
  if (!data) throw notFound("Chat");
  const vault = data.chat.vault_id ? { id: data.chat.vault_id, name: data.chat.vault_name ?? "the Vault" } : null;
  const outside = allowedOnly(opts.outside, opts.allowed);
  const notes = await questionNotes(orgId, userId, opts);
  const earlier = await threadFiles(orgId, userId, chatId);
  const attached = [...earlier, ...(notes.files ?? []).filter((f) => !earlier.some((e) => e.id === f.id))];
  // Writing a plan counts as an answer: one at a time in a thread, and Stop ends it.
  const signal = startRun(chatId);
  let steps: PlanStep[];
  try {
    steps = await draftSteps(orgId, askText(question, { quote: notes.quote }), vault, attached, outside, opts.speed, signal);
  } catch (err) {
    if (!signal.aborted) throw err;
    steps = [];
  } finally {
    endRun(chatId);
  }
  if (signal.aborted) throw new HttpError(CONFLICT, "Stopped.");
  return withOrg(orgId, (db) => insertPlan(db, orgId, userId, chatId, { question, kind: "custom", steps, outside, speed: opts.speed, mode: opts.mode, notes }));
}

/** The built-in due diligence memo plan, in a thread on the data room Vault. */
export async function createDdPlan(orgId: string, userId: string, chatId: string): Promise<PlanRow> {
  const data = await getChat(orgId, userId, chatId);
  if (!data || !data.chat.vault_id) throw notFound("Chat");
  const question = `Write a due diligence memo on the files in ${data.chat.vault_name ?? "this Vault"}.`;
  const steps = DD_STEPS.map((s) => newStep(s));
  return withOrg(orgId, (db) => insertPlan(db, orgId, userId, chatId, { question, kind: "dd_memo", steps, outside: NO_SOURCES, speed: "standard", mode: "draft" }));
}

// ---------------------------------------------------------------------------
// Reading and changing a plan
// ---------------------------------------------------------------------------

async function loadPlan(db: Db, planId: string): Promise<PlanRow | null> {
  if (!isUuid(planId)) return null;
  const r = await db.query<PlanRow>(`SELECT ${PLAN_COLUMNS} FROM task_plans WHERE id = $1`, [planId]);
  return r.rows[0] ?? null;
}

export async function listPlans(orgId: string, chatId: string): Promise<PlanRow[]> {
  return withOrg(orgId, async (db) => (await db.query<PlanRow>(`SELECT ${PLAN_COLUMNS} FROM task_plans WHERE chat_id = $1 ORDER BY created_at`, [chatId])).rows);
}

/** A plan the user may see: in their own thread, or in a thread shared with them. "own" needs their own thread. */
export async function getPlan(orgId: string, userId: string, planId: string, need: "see" | "own" = "see"): Promise<PlanRow> {
  const plan = await withOrg(orgId, (db) => loadPlan(db, planId));
  if (!plan) throw notFound("Plan");
  const chat = need === "own" ? await getChat(orgId, userId, plan.chat_id) : await getSharedChat(orgId, userId, plan.chat_id);
  if (!chat) throw notFound("Plan");
  return plan;
}

/** The plan with the firm's AI use and allowance this month. */
export async function planView(orgId: string, userId: string, planId: string) {
  const plan = await getPlan(orgId, userId, planId);
  const usage = await usageSummary(orgId);
  return { plan, usage: { tokens: usage.tokens, limit: usage.limit } };
}

export async function editPlan(orgId: string, userId: string, planId: string, steps: PlanStep[]): Promise<PlanRow> {
  const plan = await getPlan(orgId, userId, planId, "own");
  if (plan.status !== "draft") throw new HttpError(CONFLICT, "This plan has already been approved.");
  return withOrg(orgId, async (db) => {
    const r = await db.query<PlanRow>(`UPDATE task_plans SET steps = $2, updated_at = now() WHERE id = $1 RETURNING ${PLAN_COLUMNS}`, [planId, JSON.stringify(steps)]);
    await audit(db, orgId, userId, "plan.edited", plan.question.slice(0, SUMMARY_CHARS), { planId, steps: steps.length });
    return r.rows[0];
  });
}

async function queue(orgId: string, planId: string): Promise<void> {
  await enqueue("task-plan", orgId, { planId }, { uniqueKey: `task-plan:${planId}`, maxAttempts: 1 });
}

/** Approve a draft (with the steps as edited) and start it in the background. */
export async function approvePlan(orgId: string, userId: string, planId: string, steps: PlanStep[] | null): Promise<PlanRow> {
  const plan = await getPlan(orgId, userId, planId, "own");
  if (plan.status !== "draft") throw new HttpError(CONFLICT, "This plan was already approved.");
  const next = await withOrg(orgId, async (db) => {
    const r = await db.query<PlanRow>(
      `UPDATE task_plans SET status = 'queued', steps = COALESCE($2::jsonb, steps), updated_at = now() WHERE id = $1 AND status = 'draft' RETURNING ${PLAN_COLUMNS}`,
      [planId, steps ? JSON.stringify(steps) : null],
    );
    if (r.rows[0]) await audit(db, orgId, userId, "plan.approved", plan.question.slice(0, SUMMARY_CHARS), { planId, steps: r.rows[0].steps.length });
    return r.rows[0];
  });
  if (!next) throw new HttpError(CONFLICT, "This plan was already approved.");
  await queue(orgId, planId);
  return next;
}

export async function stopPlan(orgId: string, userId: string, planId: string): Promise<PlanRow> {
  const plan = await getPlan(orgId, userId, planId, "own");
  if (!isActive(plan.status)) throw new HttpError(CONFLICT, "This plan is not running.");
  return withOrg(orgId, async (db) => {
    const r = await db.query<PlanRow>(
      `UPDATE task_plans SET status = CASE WHEN status = 'queued' THEN 'stopped' ELSE 'stopping' END, updated_at = now() WHERE id = $1 RETURNING ${PLAN_COLUMNS}`,
      [planId],
    );
    await audit(db, orgId, userId, "plan.stopped", plan.question.slice(0, SUMMARY_CHARS), { planId, step: plan.current + 1 });
    return r.rows[0];
  });
}

export async function resumePlan(orgId: string, userId: string, planId: string): Promise<PlanRow> {
  const plan = await getPlan(orgId, userId, planId, "own");
  if (plan.status !== "stopped" && plan.status !== "failed") throw new HttpError(CONFLICT, "Only a stopped plan can be resumed.");
  const next = await withOrg(orgId, async (db) => {
    const r = await db.query<PlanRow>(`UPDATE task_plans SET status = 'queued', error = NULL, updated_at = now() WHERE id = $1 RETURNING ${PLAN_COLUMNS}`, [planId]);
    await audit(db, orgId, userId, "plan.resumed", plan.question.slice(0, SUMMARY_CHARS), { planId, step: plan.current + 1 });
    return r.rows[0];
  });
  await queue(orgId, planId);
  return next;
}

// ---------------------------------------------------------------------------
// Running a plan (background job)
// ---------------------------------------------------------------------------

type StepResult = { output: string; sources: Source[]; agentSteps: AgentStep[]; files: string[]; tableId?: string; memo?: { id: string; filename: string }; badQuotes?: string[] };
type RunCtx = { orgId: string; userId: string; plan: PlanRow; vault: { id: string; name: string } | null; about: AnswerNotes; /** The person asked for a draft. */ draft: boolean; attached: ChatFile[]; last: boolean; index: number };

const OPEN_QUESTIONS = "open questions";
const NONE = new Set(["none", "none."]);

/** Bullet points in a step's output. Bullets after an "Open questions" line are questions; the rest are facts. */
export function notesFrom(output: string): { facts: string[]; questions: string[] } {
  const lines = output.split("\n").map((l) => l.trim());
  const split = lines.findIndex((l) => l.toLowerCase().includes(OPEN_QUESTIONS));
  const bullets = (ls: string[]) => ls.filter((l) => l.startsWith("- ") || l.startsWith("* ")).map((l) => l.slice(BULLET).trim().slice(0, MAX_NOTE_CHARS));
  const facts = bullets(split < 0 ? lines : lines.slice(0, split)).slice(0, MAX_FACTS_PER_STEP);
  const questions = split < 0 ? [] : bullets(lines.slice(split + 1)).filter((q) => !NONE.has(q.toLowerCase()));
  return { facts, questions };
}

function stepPrompt(ctx: RunCtx): string {
  const { plan, index } = ctx;
  const list = plan.steps.map((s, i) => `${i + 1}. ${s.title}${s.detail ? ` - ${s.detail}` : ""}`).join("\n");
  const facts = plan.notes.facts.map((f) => `- (step ${f.step}) ${f.text}`).join("\n");
  const step = plan.steps[index];
  return `The task: ${askText(plan.question, ctx.about)}\n\nThe approved plan:\n${list}\n\nNotes from earlier steps:\n${facts || "(none yet)"}\n\nNow do step ${index + 1} only: ${step.title}. ${step.detail}`;
}

const STEP_RULES =
  "You are doing one step of an approved plan. Do only that step. Then write your findings as short bullet points that start with '- ', " +
  "each with its source number like [3]. End with a line 'Open questions:' and bullet points for anything still unclear, or '- None'.";
const ANSWER_RULES =
  "This is the last step of an approved plan. Use the notes and the sources already found (their numbers still work), check anything you need, then write the final answer for the user.";

const oneLine = (s: string) => s.split("\n").join(" ").trim();

const actions: Record<PlanAction, (ctx: RunCtx) => Promise<StepResult>> = {
  list: async (ctx) => {
    if (ctx.last) return writeAnswer(ctx);
    if (!ctx.vault && !ctx.attached.length) return { output: "This thread has no Vault, so there are no files to list.", sources: ctx.plan.sources, agentSteps: [], files: [] };
    const where = ctx.vault?.name ?? "this thread";
    const files = await withOrg(ctx.orgId, (db) => filesIn(db, ctx.vault?.id ?? null, ctx.attached));
    const types = Array.from(new Set(files.map((f) => f.doc_type || "Other")));
    const counts = types.map((t) => {
      const n = files.filter((f) => (f.doc_type || "Other") === t).length;
      return `${t}: ${n} ${n === 1 ? "file" : "files"}`;
    });
    const names = files.slice(0, MAX_LIST_LINES).map((f) => f.filename);
    const more = files.length > MAX_LIST_LINES ? ` (and ${files.length - MAX_LIST_LINES} more)` : "";
    return {
      output: `${files.length} ${files.length === 1 ? "file" : "files"} in ${where}.\n\n${counts.join("; ")}.\n\nFiles: ${names.join("; ")}${more}`,
      sources: ctx.plan.sources,
      agentSteps: [{ kind: "list", text: `Listed the files in ${where}`, detail: `${files.length} files` }],
      files: [],
    };
  },
  table: async (ctx) => {
    if (ctx.last) return writeAnswer(ctx);
    if (!ctx.vault) return { output: "This thread has no Vault, so no table was built.", sources: ctx.plan.sources, agentSteps: [], files: [] };
    const t = await buildDdTable(ctx.orgId, ctx.userId, ctx.vault.id, ctx.plan.steps[ctx.index].detail, ctx.plan.sources);
    const fresh = t.sources.slice(ctx.plan.sources.length);
    const lines = t.byColumn.map((c) => {
      const shown = c.cites.slice(0, MAX_CITES_PER_LINE).map((n) => `[${n}]`).join("");
      const more = c.cites.length > MAX_CITES_PER_LINE ? ` and ${c.cites.length - MAX_CITES_PER_LINE} more in the table` : "";
      return `- ${c.label}: found in ${c.found} of ${t.files} files ${shown}${more}`.trim();
    });
    return {
      output: `Built the review table "${t.tableName}" (${t.byColumn.length} columns, ${t.files} files).\n${lines.join("\n")}`,
      sources: storedSources(t.sources),
      agentSteps: [{ kind: "table", text: `Built review table ${t.tableName}`, detail: `${fresh.length} answers with quotes` }],
      files: Array.from(new Set(fresh.map((s) => s.filename))),
      tableId: t.tableId,
    };
  },
  agent: (ctx) => research(ctx),
  memo: (ctx) => research(ctx),
};

async function research(ctx: RunCtx): Promise<StepResult> {
  const { plan } = ctx;
  if (ctx.last) return writeAnswer(ctx);
  const step = plan.steps[ctx.index];
  if (aiMode() === "demo") {
    const r = await demoResearch(ctx.orgId, ctx.vault, `${step.title} ${step.detail}`, plan.sources, ctx.attached);
    const fresh = r.sources.slice(plan.sources.length);
    const bullets = fresh.map((s) => `- ${[s.filename, placeName(s)].filter(Boolean).join(", ")}: "${oneLine(s.text.slice(0, DEMO_SNIPPET))}" [${s.n}]`);
    const output = `${bullets.join("\n") || "Nothing matched in the files."}\n\nOpen questions:\n- Demo mode: no AI read these passages, so check them.`;
    return { output, sources: r.sources, agentSteps: r.steps, files: Array.from(new Set(fresh.map((s) => s.filename))) };
  }
  const r = await runAgent({
    orgId: ctx.orgId,
    vault: ctx.vault,
    files: ctx.attached,
    sources: plan.outside,
    speed: plan.speed,
    startSources: plan.sources,
    extraSystem: STEP_RULES,
    history: [],
    question: stepPrompt(ctx),
    said: saidInPlan(plan),
    mode: "ask",
    emit: () => undefined,
  });
  const fresh = r.sources.slice(plan.sources.length);
  return { output: r.answer, sources: r.sources, agentSteps: r.steps, files: Array.from(new Set(fresh.map((s) => s.filename))), badQuotes: r.badQuotes };
}

/** What a step may quote without a source: the person's question, and quotes earlier steps found in the files. */
const saidInPlan = (plan: PlanRow) => [plan.question, ...(plan.sources.length ? plan.steps.flatMap((s) => goodQuotes(s.output, s.badQuotes)) : [])].join("\n");

function demoMemo(plan: PlanRow): string {
  const facts = plan.notes.facts.map((f) => `- ${f.text}`).join("\n");
  const questions = Array.from(new Set(plan.notes.questions)).map((q) => `- ${q}`).join("\n");
  const title = plan.kind === "dd_memo" ? "# Due diligence memo" : "# Findings";
  return `${title}\n\n_Demo mode: no ANTHROPIC_API_KEY is set, so this was put together from the notes without AI._\n\n## Task\n\n${plan.question}\n\n## What the files say\n\n${facts || "- Nothing was found."}\n\n## Open questions\n\n${questions || "- None."}`;
}

async function writeAnswer(ctx: RunCtx): Promise<StepResult> {
  const { plan } = ctx;
  const memoStep = plan.kind === "dd_memo" || plan.steps[ctx.index].action === "memo";
  const answer =
    aiMode() === "demo"
      ? { answer: demoMemo(plan), sources: plan.sources, steps: [] as AgentStep[] }
      : await runAgent({
          orgId: ctx.orgId,
          vault: ctx.vault,
          files: ctx.attached,
          sources: plan.outside,
          speed: plan.speed,
          startSources: plan.sources,
          extraSystem: ANSWER_RULES,
          history: [],
          question: stepPrompt(ctx),
          said: saidInPlan(plan),
          mode: memoStep || ctx.draft ? "draft" : "ask",
          emit: () => undefined,
        });
  const memoTitle = plan.kind === "dd_memo" ? "Due diligence memo" : "Plan memo";
  const memo = memoStep && ctx.vault ? await saveMemo(ctx.orgId, ctx.userId, ctx.vault.id, memoTitle, answer.answer, new Set(answer.sources.map((s) => s.n))) : null;
  const saved = memo ? `\n\n_Saved to ${ctx.vault?.name} as ${memo.filename}._` : "";
  return { output: answer.answer + saved, sources: storedSources(answer.sources), agentSteps: answer.steps, files: [], memo: memo ?? undefined, badQuotes: answer.badQuotes };
}

async function save(orgId: string, planId: string, sets: string, args: unknown[]): Promise<PlanRow> {
  return withOrg(orgId, async (db) => (await db.query<PlanRow>(`UPDATE task_plans SET ${sets}, updated_at = now() WHERE id = $1 RETURNING ${PLAN_COLUMNS}`, [planId, ...args])).rows[0]);
}

const withStep = (steps: PlanStep[], i: number, patch: Partial<PlanStep>) => steps.map((s, k) => (k === i ? { ...s, ...patch } : s));

/** Job: run the plan from its current step to the end, unless someone stops it. */
export async function runPlanJob(orgId: string, planId: string): Promise<void> {
  const plan = await withOrg(orgId, (db) => loadPlan(db, planId));
  if (!plan || !isActive(plan.status)) return;
  if (plan.status === "stopping") {
    await save(orgId, planId, "status = 'stopped'", []);
    return;
  }
  const userId = plan.user_id ?? "";
  const chat = await withOrg(orgId, async (db) => {
    const c = await db.query<{ vault_id: string | null; vault_name: string | null; title: string }>(
      "SELECT c.vault_id, v.name AS vault_name, c.title FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id WHERE c.id = $1",
      [plan.chat_id],
    );
    const row = c.rows[0];
    if (!row || !userId) return null;
    if (row.vault_id && !(await canSeeVault(db, userId, row.vault_id))) return null;
    return row;
  });
  if (!chat) {
    await save(orgId, planId, "status = 'failed', error = $2", ["The thread or its Vault is no longer available to you."]);
    return;
  }
  const vault = chat.vault_id ? { id: chat.vault_id, name: chat.vault_name ?? "the Vault" } : null;
  await save(orgId, planId, "status = 'running', started_at = COALESCE(started_at, now())", []);
  const attached = await threadFiles(orgId, userId, plan.chat_id);
  const asked = await withOrg(orgId, async (db) => (await db.query<{ notes: AnswerNotes; mode: ChatMode }>("SELECT notes, mode FROM messages WHERE id = $1", [plan.message_id])).rows[0]);
  await inOrg(orgId, () => runFrom(orgId, userId, planId, { vault, about: asked?.notes ?? {}, draft: asked?.mode === "draft", attached, title: chat.title }), userId);
}

async function runFrom(orgId: string, userId: string, planId: string, chat: Pick<RunCtx, "vault" | "about" | "draft" | "attached"> & { title: string }): Promise<void> {
  const plan = await withOrg(orgId, (db) => loadPlan(db, planId));
  if (!plan) return;
  if (plan.status === "stopping" || plan.status === "stopped") {
    await save(orgId, planId, "status = 'stopped'", []);
    return;
  }
  const i = plan.current;
  // Every step is done, but the answer was not posted before the last run ended.
  if (i >= plan.steps.length) return postAnswer(orgId, userId, planId, chat);
  const last = i === plan.steps.length - 1;
  await save(orgId, planId, "steps = $2", [JSON.stringify(withStep(plan.steps, i, { status: "running", output: "" }))]);
  try {
    const { result, tokens } = await withTally(() => actions[plan.steps[i].action]({ orgId, userId, plan, vault: chat.vault, about: chat.about, draft: chat.draft, attached: chat.attached, last, index: i }));
    const found = last ? { facts: [], questions: [] } : notesFrom(result.output);
    const notes: PlanNotes = {
      files: Array.from(new Set([...plan.notes.files, ...result.files])),
      facts: [...plan.notes.facts, ...found.facts.map((text) => ({ step: i + 1, text }))],
      questions: Array.from(new Set([...plan.notes.questions, ...found.questions])),
    };
    const steps = withStep(plan.steps, i, { status: "done", output: result.output, tokens, ...(result.badQuotes?.length && { badQuotes: result.badQuotes }) });
    await save(
      orgId,
      planId,
      "steps = $2, current = $3, notes = $4, sources = $5, agent_steps = $6, tokens = tokens + $7, table_id = COALESCE($8, table_id), memo_id = COALESCE($9, memo_id)",
      [JSON.stringify(steps), i + 1, JSON.stringify(notes), JSON.stringify(result.sources), JSON.stringify([...plan.agent_steps, ...result.agentSteps]), tokens, result.tableId ?? null, result.memo?.id ?? null],
    );
    if (last) return postAnswer(orgId, userId, planId, chat);
    return runFrom(orgId, userId, planId, chat);
  } catch (err) {
    const known = err instanceof AiError || err instanceof HttpError;
    if (!known) console.error("plan step", err);
    const message = known ? (err as Error).message : "This step failed. You can resume the plan to try it again.";
    await save(orgId, planId, "status = 'failed', error = $2, steps = $3", [message, JSON.stringify(withStep(plan.steps, i, { status: "failed" }))]);
  }
}

/** Put the finished plan's answer in the thread. When that fails, the plan can be resumed and only this is tried again. */
async function postAnswer(orgId: string, userId: string, planId: string, chat: { title: string; draft: boolean }): Promise<void> {
  try {
    await finish(orgId, userId, planId, chat);
  } catch (err) {
    console.error("plan answer", err);
    await save(orgId, planId, "status = 'failed', error = $2", ["The answer is ready, but it couldn't be added to the thread. Resume the plan to try again."]);
  }
}

/** The job could not finish (the server stopped). The step is marked failed, so the plan can be resumed from it. */
export async function planFailed(orgId: string, planId: string, message: string): Promise<void> {
  const plan = await withOrg(orgId, (db) => loadPlan(db, planId));
  if (!plan || !isActive(plan.status)) return;
  await save(orgId, planId, "status = 'failed', error = $2, steps = $3", [message, JSON.stringify(withStep(plan.steps, plan.current, { status: "failed" }))]);
}

async function finish(orgId: string, userId: string, planId: string, { title, draft }: { title: string; draft: boolean }): Promise<void> {
  const plan = await withOrg(orgId, (db) => loadPlan(db, planId));
  const answer = plan?.steps.at(-1);
  if (!plan || !answer || plan.answer_id) return;
  const notes: AnswerNotes = answer.badQuotes?.length ? { badQuotes: answer.badQuotes } : {};
  await withOrg(orgId, async (db) => {
    const m = await db.query<{ id: string }>(
      "INSERT INTO messages (org_id, chat_id, role, content, sources, steps, mode, notes) VALUES ($1, $2, 'assistant', $3, $4, $5, $6, $7) RETURNING id",
      [orgId, plan.chat_id, answer.output, JSON.stringify(citedOnly(answer.output, plan.sources)), JSON.stringify(plan.agent_steps), plan.kind === "dd_memo" || draft ? "draft" : "ask", JSON.stringify(notes)],
    );
    await db.query("UPDATE task_plans SET status = 'done', answer_id = $2, finished_at = now(), updated_at = now() WHERE id = $1", [planId, m.rows[0].id]);
    await db.query("UPDATE chats SET updated_at = now() WHERE id = $1", [plan.chat_id]);
    await audit(db, orgId, userId, "plan.done", plan.question.slice(0, SUMMARY_CHARS), { planId, steps: plan.steps.length, tokens: Number(plan.tokens) });
    await notify(
      db,
      orgId,
      [userId],
      { kind: "plan", title: `Done: ${title}`, body: `Your ${plan.steps.length}-step task is finished.`, link: `/chat/${plan.chat_id}` },
      process.env.APP_URL ?? "",
    );
  });
}
