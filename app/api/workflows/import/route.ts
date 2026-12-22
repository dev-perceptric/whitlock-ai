import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { readWorkflowFile } from "@/lib/workflow-file";
import { addWorkflow } from "@/lib/workflows";

const FILE_MAX = 400_000;

/** Add a workflow from a file that was exported here or at another firm. */
export const POST = route(async (req, ctx) => {
  const { text } = await readJson<{ text?: unknown }>(req);
  if (typeof text !== "string" || text.length > FILE_MAX) throw new HttpError(BAD_REQUEST, "This file is too large to be a workflow.");
  const w = readWorkflowFile(text);
  const id = await withOrg(ctx.org.id, async (db) => {
    await audit(db, ctx.org.id, ctx.user.id, "workflow.imported", w.name);
    return addWorkflow(db, ctx.org.id, ctx.user.id, w);
  });
  return json({ id });
});
