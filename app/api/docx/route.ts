import { draftDocx } from "@/lib/court-docx";
import { readCourt } from "@/lib/court-paper";
import { DOCX_MIME, safeFilename, sourceNumbers } from "@/lib/docx";
import { fileResponse, readJson, route, str } from "@/lib/http";

const MAX_TITLE = 200;
const MAX_MARKDOWN = 400_000;

/** Turn a Markdown draft into a Word file and send it back. Court details lay it out as a filing. */
export const POST = route(async (req) => {
  const body = await readJson(req);
  const title = str(body.title, "Title", MAX_TITLE, false) || "Draft";
  const markdown = str(body.markdown, "Draft", MAX_MARKDOWN);
  const data = await draftDocx(markdown, title, readCourt(body.court), sourceNumbers(body.sources));
  return fileResponse(data, safeFilename(title, ".docx"), DOCX_MIME);
}, { always: true });
