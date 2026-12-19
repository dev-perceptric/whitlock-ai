import { DOCX_MIME, markdownToDocx, safeFilename } from "@/lib/docx";
import { fileResponse, readJson, route, str } from "@/lib/http";

const MAX_TITLE = 200;
const MAX_MARKDOWN = 400_000;

/** Turn a Markdown draft into a Word file and send it back. */
export const POST = route(async (req) => {
  const body = await readJson(req);
  const title = str(body.title, "Title", MAX_TITLE, false) || "Draft";
  const markdown = str(body.markdown, "Draft", MAX_MARKDOWN);
  const data = await markdownToDocx(markdown, title);
  return fileResponse(data, safeFilename(title, ".docx"), DOCX_MIME);
}, { always: true });
