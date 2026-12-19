import "server-only";
import { isUuid, withOrg } from "./db";
import { audit } from "./audit";
import { AiError, runStep } from "./ai";
import { fillPrompt, type WorkflowStep } from "./templates";
import { getDocumentPages } from "./vaults";
import { canSeeVault } from "./access";
import { HttpError, str } from "./http";

export type WorkflowRow = { id: string; name: string; description: string; steps: WorkflowStep[]; updated_at: Date };
export type StepOutput = { title: string; output: string };

export const MAX_STEPS = 10;
const MAX_INPUT_CHARS = 400_000;

export function parseSteps(value: unknown): WorkflowStep[] {
  if (!Array.isArray(value) || value.length === 0) throw new HttpError(400, "Add at least one step.");
  if (value.length > MAX_STEPS) throw new HttpError(400, `A workflow can have at most ${MAX_STEPS} steps.`);
  return value.map((s, i) => {
    const step = (s ?? {}) as Record<string, unknown>;
    return {
      title: str(step.title, `Step ${i + 1} title`, 120),
      prompt: str(step.prompt, `Step ${i + 1} prompt`, 20000),
    };
  });
}

export async function getWorkflow(orgId: string, id: string): Promise<WorkflowRow | null> {
  if (!isUuid(id)) return null;
  return withOrg(orgId, async (db) => {
    const r = await db.query<WorkflowRow>(
      "SELECT id, name, description, steps, updated_at FROM workflows WHERE id = $1",
      [id],
    );
    return r.rows[0] ?? null;
  });
}

/**
 * Run a workflow on pasted text or on one document. Steps run in order;
 * each step's output is saved as soon as it finishes.
 */
export async function runWorkflow(
  orgId: string,
  userId: string,
  workflowId: string,
  input: { text?: string; documentId?: string },
): Promise<string> {
  const wf = await getWorkflow(orgId, workflowId);
  if (!wf) throw new HttpError(404, "Workflow not found.");

  let inputText: string;
  let inputLabel: string;
  if (input.documentId) {
    const docId = input.documentId;
    if (!isUuid(docId)) throw new HttpError(404, "Document not found.");
    const doc = await withOrg(orgId, async (db) => {
      const r = await db.query<{ filename: string; status: string; vault_id: string }>("SELECT filename, status, vault_id FROM documents WHERE id = $1", [docId]);
      if (!r.rows.length || !(await canSeeVault(db, userId, r.rows[0].vault_id))) return null;
      return { ...r.rows[0], pages: await getDocumentPages(db, docId) };
    });
    if (!doc) throw new HttpError(404, "Document not found.");
    if (doc.status !== "ready") throw new HttpError(400, "That document is not ready yet.");
    inputText = doc.pages.map((p, i) => `[Page ${i + 1}]\n${p}`).join("\n\n");
    inputLabel = doc.filename;
  } else {
    inputText = (input.text ?? "").trim();
    if (!inputText) throw new HttpError(400, "Paste some text or choose a document.");
    inputLabel = `Pasted text (${inputText.length.toLocaleString("en-US")} characters)`;
  }
  if (inputText.length > MAX_INPUT_CHARS) {
    throw new HttpError(400, "This input is too long for one run. Split it into smaller documents.");
  }

  const runId = await withOrg(orgId, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO workflow_runs (org_id, workflow_id, status, input_label, created_by) VALUES ($1, $2, 'running', $3, $4) RETURNING id",
      [orgId, workflowId, inputLabel, userId],
    );
    await audit(db, orgId, userId, "workflow.ran", wf.name, { runId: r.rows[0].id, input: inputLabel });
    return r.rows[0].id;
  });

  const outputs: StepOutput[] = [];
  let previous = "";
  try {
    for (const step of wf.steps) {
      const output = await runStep(step.title, fillPrompt(step.prompt, inputText, previous));
      outputs.push({ title: step.title, output });
      previous = output;
      await withOrg(orgId, (db) =>
        db.query("UPDATE workflow_runs SET outputs = $2 WHERE id = $1", [runId, JSON.stringify(outputs)]),
      );
    }
    await withOrg(orgId, (db) =>
      db.query("UPDATE workflow_runs SET status = 'done', finished_at = now() WHERE id = $1", [runId]),
    );
  } catch (err) {
    const message = err instanceof AiError ? err.message : "The run failed. Please try again.";
    if (!(err instanceof AiError)) console.error(err);
    await withOrg(orgId, (db) =>
      db.query("UPDATE workflow_runs SET status = 'failed', error = $2, finished_at = now() WHERE id = $1", [runId, message]),
    );
  }
  return runId;
}
