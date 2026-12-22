import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { fileResponse, notFound, route } from "@/lib/http";
import { workflowFile } from "@/lib/workflow-file";
import { getWorkflow } from "@/lib/workflows";
import { safeName } from "@/lib/zip-names";

const INDENT = 2;

/** Save a workflow as a file to share. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const w = await getWorkflow(ctx.org.id, id);
  if (!w) throw notFound("Workflow");
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "workflow.exported", w.name));
  return fileResponse(Buffer.from(JSON.stringify(workflowFile(w), null, INDENT)), `${safeName(w.name)}.workflow.json`, "application/json");
}, { always: true });
