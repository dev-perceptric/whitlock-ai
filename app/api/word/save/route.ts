import { saveFromWord } from "@/lib/dms";
import { json, readJson } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

export const maxDuration = 120;

/** Save the open Word file as a new version, in Whitlock and in iManage or NetDocuments. */
export const POST = wordRoute(async (req, ctx) => json(await saveFromWord(ctx.org.id, ctx.user.id, await readJson(req))));
