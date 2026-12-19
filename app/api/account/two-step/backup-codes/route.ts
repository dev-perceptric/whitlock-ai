import { newBackupCodesFor } from "@/lib/accounts";
import { json, readJson, route } from "@/lib/http";

/** Replace the backup codes (needs a current code). */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  return json({ backupCodes: await newBackupCodesFor(ctx.user.id, typeof body.code === "string" ? body.code : "") });
}, { always: true });
