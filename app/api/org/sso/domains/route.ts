import { addDomain } from "@/lib/sso";
import { json, readJson, route } from "@/lib/http";

/** Start claiming an email domain. Returns the TXT record to add. */
export const POST = route(async (req, ctx) => json(await addDomain(ctx.org.id, ctx.user.id, (await readJson(req)).domain)), { admin: true, always: true });
