import { buildWorkflow } from "@/lib/builder";
import { json, readJson, route, str } from "@/lib/http";

const DESCRIPTION_MAX = 2000;

/** Build a workflow from a plain description. Nothing is saved; the editor shows it first. */
export const POST = route(async (req) => {
  const description = str((await readJson(req)).description, "Description", DESCRIPTION_MAX);
  return json(await buildWorkflow(description));
});
