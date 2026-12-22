import { findExport } from "@/lib/data-controls";
import { json, readJson, route } from "@/lib/http";

/** Say which export a zip came from, by its fingerprint. The zip itself never leaves the person's computer. */
export const POST = route(
  async (req, ctx) => {
    const { hash } = await readJson<{ hash?: unknown }>(req);
    return json({ found: await findExport(ctx.org.id, String(hash ?? ""), ctx.user.id) });
  },
  { admin: true, always: true },
);
