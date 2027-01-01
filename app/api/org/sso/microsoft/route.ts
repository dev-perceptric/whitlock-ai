import { setMsTenant } from "@/lib/sso";
import { json, readJson, route } from "@/lib/http";

/** The firm's Microsoft Entra tenant id. An empty value turns Microsoft sign-in by email off. Owners only. */
export const PUT = route(async (req, ctx) => json({ tenantId: await setMsTenant(ctx.org.id, ctx.user.id, (await readJson(req)).tenantId) }), { owner: true, always: true });
