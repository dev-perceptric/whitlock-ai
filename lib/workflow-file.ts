import { BAD_REQUEST, HttpError, str } from "./errors";
import { parseInputs, parsePracticeArea, parseSteps, type WorkflowRow } from "./workflows";

// A workflow saved as a file, so one firm can share it with another or move it between firms.

const KIND = "whitlock-workflow";
const VERSION = 1;
const NAME_MAX = 120;
const DESCRIPTION_MAX = 500;
const NOT_OURS = "This file isn't a Whitlock workflow. Export one from a workflow's page, then try that file.";

export type SharedWorkflow = Pick<WorkflowRow, "name" | "description" | "steps" | "inputs" | "practice_area">;

/** What goes in the file. It holds the steps only, and nothing about the firm, its people or its runs. */
export function workflowFile(w: SharedWorkflow) {
  return { kind: KIND, version: VERSION, name: w.name, description: w.description, practiceArea: w.practice_area, inputs: w.inputs, steps: w.steps };
}

/** Read a workflow file someone picked. Every part is checked again, as if it were typed in. */
export function readWorkflowFile(text: string): SharedWorkflow {
  let data: Record<string, unknown> | null = null;
  try {
    data = JSON.parse(text) as Record<string, unknown> | null;
  } catch {
    // Not JSON, so the check below says it is not ours.
  }
  if (data?.kind !== KIND) throw new HttpError(BAD_REQUEST, NOT_OURS);
  if (typeof data.version !== "number" || data.version > VERSION) throw new HttpError(BAD_REQUEST, "This file came from a newer version of Whitlock, so it can't be read here yet.");
  return {
    name: str(data.name, "Workflow name", NAME_MAX),
    description: str(data.description, "Description", DESCRIPTION_MAX, false),
    practice_area: parsePracticeArea(data.practiceArea),
    inputs: parseInputs(data.inputs),
    steps: parseSteps(data.steps),
  };
}
