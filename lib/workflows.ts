import "server-only";
import { query, isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { AiError, runStep } from "./ai";
import {
  inputKey,
  isInputKey,
  DEFAULT_INPUTS,
  fillPrompt,
  INPUT_TYPES,
  PRACTICE_AREAS,
  TEMPLATES,
  type InputType,
  type PracticeArea,
  type WorkflowInput,
  type WorkflowStep,
} from "./templates";
import { getDocumentPages } from "./vaults";
import { canSeeVault, logWallBlock, requireMatter, runNotWalledSql, visibleVaultSql } from "./access";
import { BAD_REQUEST, HttpError, notFound, str } from "./errors";
import { enqueue } from "./jobs";
import { isAdmin, type Role } from "./roles";

export type WorkflowRow = {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  practice_area: PracticeArea;
  inputs: WorkflowInput[];
  updated_at: Date;
  created_by: string | null;
};
export type StepOutput = { title: string; output: string };

/** What the user gave for one input: a file or pasted text, several files, a Vault, or a text answer. */
export type InputValue = { documentId?: string; documentIds?: string[]; vaultId?: string; text?: string };
export type RunValues = Record<string, InputValue>;

export const MAX_STEPS = 10;
export const MAX_INPUTS = 5;
export const MAX_FILES = 10;
const MIN_FILES = 2;
const MAX_INPUT_CHARS = 400_000;
const MAX_TEXT_ANSWER = 5000;
const STEP_TITLE_MAX = 120;
const STEP_PROMPT_MAX = 20000;
const INPUT_LABEL_MAX = 80;
const STALL_MINUTES = 10;
const MS_PER_MINUTE = 60_000;

/** A run that has not saved anything for this long is treated as stopped. */
export const STALL_MS = STALL_MINUTES * MS_PER_MINUTE;

export function parseSteps(value: unknown): WorkflowStep[] {
  if (!Array.isArray(value) || value.length === 0) throw new HttpError(BAD_REQUEST, "Add at least one step.");
  if (value.length > MAX_STEPS) throw new HttpError(BAD_REQUEST, `A workflow can have at most ${MAX_STEPS} steps.`);
  return value.map((s, i) => {
    const step = (s ?? {}) as Record<string, unknown>;
    return {
      title: str(step.title, `Step ${i + 1} title`, STEP_TITLE_MAX),
      prompt: str(step.prompt, `Step ${i + 1} prompt`, STEP_PROMPT_MAX),
    };
  });
}

export function parsePracticeArea(value: unknown): PracticeArea {
  return (PRACTICE_AREAS as readonly unknown[]).includes(value) ? (value as PracticeArea) : "General";
}

export function parseInputs(value: unknown): WorkflowInput[] {
  const list = Array.isArray(value) ? value : [];
  if (list.length > MAX_INPUTS) throw new HttpError(BAD_REQUEST, `A workflow can ask for at most ${MAX_INPUTS} inputs.`);
  const inputs = list.map((x, i) => {
    const item = (x ?? {}) as Record<string, unknown>;
    const label = str(item.label, `Input ${i + 1} name`, INPUT_LABEL_MAX);
    const type = (INPUT_TYPES as readonly unknown[]).includes(item.type) ? (item.type as InputType) : "file";
    const key = isInputKey(item.key) ? item.key : inputKey(typeof item.key === "string" && item.key ? item.key : label);
    return { key, label, type };
  });
  const keys = new Set(inputs.map((x) => x.key));
  if (keys.size !== inputs.length) throw new HttpError(BAD_REQUEST, "Each input needs a different name.");
  if (keys.has("previous")) throw new HttpError(BAD_REQUEST, "\"previous\" is saved for the step before. Pick another input name.");
  return inputs;
}

/** The inputs a run asks for. Workflows that list none ask for one file or pasted text. */
export function inputsOf(wf: { inputs: WorkflowInput[] }): WorkflowInput[] {
  return wf.inputs.length ? wf.inputs : DEFAULT_INPUTS;
}

export async function getWorkflow(orgId: string, id: string): Promise<WorkflowRow | null> {
  if (!isUuid(id)) return null;
  return withOrg(orgId, async (db) => {
    const r = await db.query<WorkflowRow>(
      "SELECT id, name, description, steps, practice_area, inputs, updated_at, created_by FROM workflows WHERE id = $1 AND archived_at IS NULL",
      [id],
    );
    return r.rows[0] ?? null;
  });
}

/** Save a new workflow for the firm. Returns its id. */
export async function addWorkflow(db: Db, orgId: string, userId: string, w: Pick<WorkflowRow, "name" | "description" | "steps" | "inputs" | "practice_area">): Promise<string> {
  const r = await db.query<{ id: string }>(
    "INSERT INTO workflows (org_id, name, description, steps, practice_area, inputs, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
    [orgId, w.name, w.description, JSON.stringify(w.steps), w.practice_area, JSON.stringify(w.inputs), userId],
  );
  return r.rows[0].id;
}

const FORBIDDEN = 403;

/** The whole firm shares workflows, so only the author and firm admins may change or delete one. */
export const mayEditWorkflow = (wf: { created_by: string | null }, userId: string, role: Role): boolean => isAdmin(role) || wf.created_by === userId;

export async function requireWorkflowEditor(db: Db, userId: string, role: Role, id: string): Promise<void> {
  const r = isUuid(id) ? await db.query<{ created_by: string | null }>("SELECT created_by FROM workflows WHERE id = $1 AND archived_at IS NULL", [id]) : null;
  if (!r?.rows[0]) throw notFound("Workflow");
  if (!mayEditWorkflow(r.rows[0], userId, role)) throw new HttpError(FORBIDDEN, "Only the person who made this workflow or a firm admin can change it.");
}

/**
 * Delete a workflow. When other people have run it, it is hidden instead, so their runs stay.
 * Returns its name.
 */
export async function removeWorkflow(db: Db, userId: string, role: Role, id: string): Promise<string> {
  await requireWorkflowEditor(db, userId, role, id);
  // The lock makes a run that is starting right now wait for this.
  await db.query("SELECT 1 FROM workflows WHERE id = $1 FOR UPDATE", [id]);
  const hidden = await db.query<{ name: string }>(
    `UPDATE workflows SET archived_at = now()
      WHERE id = $1 AND EXISTS (SELECT 1 FROM workflow_runs r WHERE r.workflow_id = $1 AND r.created_by IS DISTINCT FROM $2) RETURNING name`,
    [id, userId],
  );
  if (hidden.rows[0]) return hidden.rows[0].name;
  const gone = await db.query<{ name: string }>("DELETE FROM workflows WHERE id = $1 RETURNING name", [id]);
  if (!gone.rows[0]) throw notFound("Workflow");
  return gone.rows[0].name;
}

async function insertTemplates(db: Db, orgId: string, userId: string | null, names: Set<string> | null): Promise<void> {
  const todo = TEMPLATES.filter((t) => !names || !names.has(t.name));
  await Promise.all(
    todo.map((t) =>
      db.query(
        "INSERT INTO workflows (org_id, name, description, steps, practice_area, inputs, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        [orgId, t.name, t.description, JSON.stringify(t.steps), t.practiceArea, JSON.stringify(t.inputs), userId],
      ),
    ),
  );
}

/** Adds the starter workflows to a new firm. */
export async function seedWorkflows(db: Db, orgId: string, userId: string | null): Promise<void> {
  await insertTemplates(db, orgId, userId, null);
}

/**
 * Firms made before the gallery get the new starter workflows once, and their
 * copies of the first four get a practice area. The flag is claimed in one UPDATE.
 */
export async function ensureGallery(orgId: string): Promise<void> {
  await addAgreementReviews(orgId);
  const claimed = await query(
    `UPDATE organizations SET settings = settings || '{"gallery": true, "agreements": true}'::jsonb
      WHERE id = $1 AND NOT (settings ? 'gallery') RETURNING id`,
    [orgId],
  );
  if (!claimed.length) return;
  await withOrg(orgId, async (db) => {
    const have = await db.query<{ name: string }>("SELECT name FROM workflows WHERE NOT draft");
    const names = new Set(have.rows.map((r) => r.name));
    await Promise.all(
      TEMPLATES.filter((t) => names.has(t.name)).map((t) =>
        db.query("UPDATE workflows SET practice_area = $2 WHERE name = $1 AND practice_area = 'General'", [t.name, t.practiceArea]),
      ),
    );
    await insertTemplates(db, orgId, null, names);
  });
}

/** Starter workflows added in December 2026. */
const AGREEMENT_REVIEWS = new Set(["Credit agreement review", "Guarantee review", "Shareholder agreement review"]);

/** Firms made before the three agreement reviews get them once. One they delete later stays deleted. */
async function addAgreementReviews(orgId: string): Promise<void> {
  const claimed = await query(
    `UPDATE organizations SET settings = settings || '{"agreements": true}'::jsonb
      WHERE id = $1 AND settings ? 'gallery' AND NOT (settings ? 'agreements') RETURNING id`,
    [orgId],
  );
  if (!claimed.length) return;
  await withOrg(orgId, async (db) => {
    const have = await db.query<{ name: string }>("SELECT name FROM workflows WHERE NOT draft");
    const skip = [...TEMPLATES.filter((t) => !AGREEMENT_REVIEWS.has(t.name)).map((t) => t.name), ...have.rows.map((r) => r.name)];
    await insertTemplates(db, orgId, null, new Set(skip));
  });
}

type Resolved = { text: string; label: string };

function joinFiles(files: { filename: string; pages: string[] }[]): string {
  return files
    .map((f, i) => `=== File ${i + 1}: ${f.filename} ===\n${f.pages.map((p, n) => `[Page ${n + 1}]\n${p}`).join("\n\n")}`)
    .join("\n\n");
}

async function loadDoc(db: Db, userId: string, docId: unknown): Promise<{ filename: string; pages: string[] }> {
  if (!isUuid(docId)) throw notFound("Document");
  const r = await db.query<{ filename: string; status: string; vault_id: string }>("SELECT filename, status, vault_id FROM documents WHERE id = $1", [docId]);
  const doc = r.rows[0];
  if (!doc || !(await canSeeVault(db, userId, doc.vault_id))) throw notFound("Document");
  if (doc.status !== "ready") throw new HttpError(BAD_REQUEST, `${doc.filename} is not ready yet.`);
  return { filename: doc.filename, pages: await getDocumentPages(db, docId) };
}

const RESOLVERS: Record<InputType, (db: Db, userId: string, input: WorkflowInput, v: InputValue) => Promise<Resolved>> = {
  file: async (db, userId, input, v) => {
    if (v.documentId) {
      const doc = await loadDoc(db, userId, v.documentId);
      return { text: doc.pages.map((p, i) => `[Page ${i + 1}]\n${p}`).join("\n\n"), label: doc.filename };
    }
    const text = (v.text ?? "").trim();
    if (!text) throw new HttpError(BAD_REQUEST, `${input.label}: choose a file or paste some text.`);
    return { text, label: `Pasted text (${text.length.toLocaleString("en-US")} characters)` };
  },
  files: async (db, userId, input, v) => {
    const ids = Array.from(new Set(Array.isArray(v.documentIds) ? v.documentIds : []));
    if (ids.length < MIN_FILES) throw new HttpError(BAD_REQUEST, `${input.label}: choose at least ${MIN_FILES} files.`);
    if (ids.length > MAX_FILES) throw new HttpError(BAD_REQUEST, `${input.label}: choose at most ${MAX_FILES} files.`);
    const docs = await Promise.all(ids.map((id) => loadDoc(db, userId, id)));
    return { text: joinFiles(docs), label: docs.map((d) => d.filename).join(", ") };
  },
  vault: async (db, userId, input, v) => {
    if (!isUuid(v.vaultId) || !(await canSeeVault(db, userId, v.vaultId))) throw notFound("Vault");
    const vault = await db.query<{ name: string }>("SELECT name FROM vaults WHERE id = $1", [v.vaultId]);
    const docs = await db.query<{ id: string; filename: string }>(
      "SELECT id, filename FROM documents WHERE vault_id = $1 AND status = 'ready' ORDER BY filename",
      [v.vaultId],
    );
    if (!docs.rows.length) throw new HttpError(BAD_REQUEST, `${input.label}: this Vault has no ready files.`);
    const files = await Promise.all(docs.rows.map(async (d) => ({ filename: d.filename, pages: await getDocumentPages(db, d.id) })));
    return { text: joinFiles(files), label: `${vault.rows[0]?.name ?? "Vault"} (${files.length} files)` };
  },
  text: async (_db, _userId, input, v) => {
    const text = str(v.text, input.label, MAX_TEXT_ANSWER);
    return { text, label: "" };
  },
};

/** Loads every input's text, checking the user can see each file and Vault. */
async function resolveInputs(orgId: string, userId: string, specs: WorkflowInput[], values: RunValues) {
  const resolved = await withOrg(orgId, (db) =>
    Promise.all(specs.map(async (s) => ({ key: s.key, ...(await RESOLVERS[s.type](db, userId, s, values[s.key] ?? {})) }))),
  );
  const total = resolved.reduce((n, r) => n + r.text.length, 0);
  if (total > MAX_INPUT_CHARS) throw new HttpError(BAD_REQUEST, "These inputs are too long for one run. Choose fewer or smaller files.");
  const texts = Object.fromEntries(resolved.map((r) => [r.key, r.text]));
  const label = resolved.map((r) => r.label).filter(Boolean).join(" · ") || "Text answers";
  return { texts, label };
}

/** Keeps only the fields each input type uses, so a run can be retried later. */
function cleanValues(specs: WorkflowInput[], values: RunValues): RunValues {
  return Object.fromEntries(
    specs.map((s) => {
      const v = values[s.key] ?? {};
      return [s.key, { documentId: v.documentId, documentIds: v.documentIds, vaultId: v.vaultId, text: v.text }];
    }),
  );
}

async function saveRun(orgId: string, runId: string, sql: string, args: unknown[]): Promise<void> {
  await withOrg(orgId, (db) => db.query(sql, [runId, ...args]));
}

/** Runs the steps not done yet, in order, and saves each output as soon as it is done. */
async function executeRun(orgId: string, runId: string, steps: WorkflowStep[], texts: Record<string, string>, done: StepOutput[]): Promise<void> {
  try {
    await steps.slice(done.length).reduce<Promise<StepOutput[]>>(async (prev, step) => {
      const outputs = await prev;
      const previous = outputs.at(-1)?.output ?? "";
      const output = await runStep(step.title, fillPrompt(step.prompt, texts, previous));
      const next = [...outputs, { title: step.title, output }];
      await saveRun(orgId, runId, "UPDATE workflow_runs SET outputs = $2, updated_at = now() WHERE id = $1", [JSON.stringify(next)]);
      return next;
    }, Promise.resolve(done));
    await saveRun(orgId, runId, "UPDATE workflow_runs SET status = 'done', finished_at = now(), updated_at = now() WHERE id = $1", []);
  } catch (err) {
    await failRun(orgId, runId, err);
  }
}

async function failRun(orgId: string, runId: string, err: unknown): Promise<void> {
  const known = err instanceof AiError || err instanceof HttpError;
  const message = known ? err.message : "The run failed. Please try again.";
  if (!known) console.error(err);
  await saveRun(orgId, runId, "UPDATE workflow_runs SET status = 'failed', error = $2, finished_at = now(), updated_at = now() WHERE id = $1", [message]);
}

/** The job could not finish (the server stopped). A run that already ended is left alone. */
export async function workflowFailed(orgId: string, runId: string, message: string): Promise<void> {
  await saveRun(orgId, runId, "UPDATE workflow_runs SET status = 'failed', error = $2, finished_at = now(), updated_at = now() WHERE id = $1 AND status = 'running'", [message]);
}

/**
 * Job: run (or finish) a workflow run. Inputs are loaded again as the person who
 * started it, so access is checked again. Steps already saved are not run twice,
 * so a run that was cut off by a restart carries on where it stopped.
 */
export async function runWorkflowJob(orgId: string, runId: string): Promise<void> {
  const run = await withOrg(orgId, async (db) => {
    const r = await db.query<{ status: string; created_by: string; inputs: RunValues; outputs: StepOutput[]; steps: WorkflowStep[]; wf_inputs: WorkflowInput[] }>(
      `SELECT r.status, r.created_by, r.inputs, r.outputs, COALESCE(r.steps, w.steps) AS steps, COALESCE(r.input_specs, w.inputs) AS wf_inputs
         FROM workflow_runs r JOIN workflows w ON w.id = r.workflow_id WHERE r.id = $1`,
      [runId],
    );
    return r.rows[0] ?? null;
  });
  if (!run || run.status !== "running") return;
  try {
    const { texts } = await resolveInputs(orgId, run.created_by, inputsOf({ inputs: run.wf_inputs }), run.inputs);
    await executeRun(orgId, runId, run.steps, texts, run.outputs ?? []);
  } catch (err) {
    await failRun(orgId, runId, err);
  }
}

/**
 * Starts a run. The inputs are checked and the run row is saved before this returns;
 * the steps then run as a background job, so closing the page or restarting the server does not stop them.
 */
export async function startRun(orgId: string, userId: string, workflowId: string, values: RunValues, matterId: string | null = null): Promise<string> {
  const wf = await getWorkflow(orgId, workflowId);
  if (!wf) throw notFound("Workflow");
  const specs = inputsOf(wf);
  const { label } = await resolveInputs(orgId, userId, specs, values);
  const kept = JSON.stringify(cleanValues(specs, values));
  const runId = await withOrg(orgId, async (db) => {
    // A run belongs to the matter its files are filed under, even when nobody picks one.
    const fileMatters = (await db.query<{ ids: string[] }>("SELECT workflow_run_matters($1::jsonb) AS ids", [kept])).rows[0].ids;
    if (matterId && !fileMatters.includes(matterId)) {
      const m = await requireMatter(db, userId, matterId);
      if (m.status === "closed") throw new HttpError(BAD_REQUEST, "This matter is closed.");
    }
    const r = await db.query<{ id: string }>(
      `INSERT INTO workflow_runs (org_id, workflow_id, status, input_label, inputs, created_by, matter_id, file_matters, steps, input_specs)
       VALUES ($1, $2, 'running', $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [orgId, workflowId, label, kept, userId, matterId ?? fileMatters[0] ?? null, fileMatters, JSON.stringify(wf.steps), JSON.stringify(specs)],
    );
    await audit(db, orgId, userId, "workflow.ran", wf.name, { runId: r.rows[0].id, input: label });
    return r.rows[0].id;
  });
  await enqueue("workflow", orgId, { runId, userId }, { uniqueKey: `workflow:${runId}` });
  return runId;
}

/** Reads the request body's {inputs} (or the older {documentId} / {text}) into run values. */
export function readValues(body: Record<string, unknown>): RunValues {
  if (body.inputs && typeof body.inputs === "object") return body.inputs as RunValues;
  const documentId = typeof body.documentId === "string" && body.documentId ? body.documentId : undefined;
  const text = typeof body.text === "string" ? body.text : undefined;
  return { input: { documentId, text } };
}

export type RunRow = {
  id: string;
  matter_id: string | null;
  workflow_id: string;
  workflow_name: string;
  status: "running" | "done" | "failed";
  input_label: string;
  inputs: RunValues;
  outputs: StepOutput[];
  error: string | null;
  created_at: Date;
  updated_at: Date;
  /** The steps this run has, as they were when it started. */
  steps: WorkflowStep[];
  /** True when the workflow was deleted since, so it can't run again. */
  deleted: boolean;
};

/** A run, for the person who started it. Runs can hold private files, so others get nothing. */
export async function getRun(orgId: string, userId: string, runId: string): Promise<RunRow | null> {
  if (!isUuid(runId)) return null;
  return withOrg(orgId, async (db) => {
    const r = await db.query<RunRow & { allowed: boolean }>(
      `SELECT r.id, r.matter_id, r.workflow_id, w.name AS workflow_name, r.status, r.input_label, r.inputs, r.outputs, r.error,
              r.created_at, r.updated_at, COALESCE(r.steps, w.steps) AS steps, w.archived_at IS NOT NULL AS deleted, ${runNotWalledSql("r", "$2")} AS allowed
         FROM workflow_runs r JOIN workflows w ON w.id = r.workflow_id
        WHERE r.id = $1 AND r.created_by = $2`,
      [runId, userId],
    );
    if (!r.rows[0]) return null;
    const { allowed, ...run } = r.rows[0];
    if (!allowed) {
      await logWallBlock(db, userId, run.workflow_name, { runId, matterId: run.matter_id });
      return null;
    }
    return run;
  });
}

/** True when a running run has not saved anything for STALL_MS (the server likely restarted). */
export function isStalled(run: { status: string; updated_at: Date }, now: number): boolean {
  return run.status === "running" && now - new Date(run.updated_at).getTime() > STALL_MS;
}

const SAMPLE_LIMIT = 200;

/** Ready files the user can see, newest first, for a workflow test run. */
export async function sampleFiles(orgId: string, userId: string) {
  return withOrg(orgId, async (db) =>
    (
      await db.query<{ id: string; filename: string; vault_id: string; vault_name: string }>(
        `SELECT d.id, d.filename, d.vault_id, v.name AS vault_name
           FROM documents d JOIN vaults v ON v.id = d.vault_id
          WHERE d.status = 'ready' AND ${visibleVaultSql("v", "$1")}
          ORDER BY d.created_at DESC LIMIT $2`,
        [userId, SAMPLE_LIMIT],
      )
    ).rows,
  );
}
