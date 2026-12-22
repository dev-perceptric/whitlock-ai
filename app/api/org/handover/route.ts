import { isUuid } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, readJson, route } from "@/lib/http";
import { handOver } from "@/lib/handover";

/** Give a former member's matters, Vaults and threads to a colleague. */
export const POST = route(
  async (req, ctx) => {
    const { from, to } = await readJson<{ from?: unknown; to?: unknown }>(req);
    if (!isUuid(from) || !isUuid(to)) throw new HttpError(BAD_REQUEST, "Pick who takes over the work.");
    return json({ moved: await handOver(ctx.org.id, ctx.user.id, from, to) });
  },
  { admin: true },
);
