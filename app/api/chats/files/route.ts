import { addChatFile, fileIds, fileStates } from "@/lib/chat-files";
import { BAD_REQUEST, HttpError } from "@/lib/errors";
import { json, route } from "@/lib/http";

/** Attach one file to a chat message that is still being written. It is saved as a document and its text is read. */
export const POST = route(async (req, ctx) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(BAD_REQUEST, "Choose a file to attach.");
  const vaultId = form?.get("vaultId");
  return json({ file: await addChatFile(ctx.org.id, ctx.user.id, typeof vaultId === "string" && vaultId ? vaultId : null, file) });
});

/** Whether attached files are ready. Scans take a while to read. */
export const GET = route(async (req, ctx) => json({ files: await fileStates(ctx.org.id, ctx.user.id, fileIds(new URL(req.url).searchParams.get("ids")?.split(","))) }));
