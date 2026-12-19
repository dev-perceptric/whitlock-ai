import { audit } from "@/lib/audit";
import { isUuid, withOrg } from "@/lib/db";
import { json, notFound, route } from "@/lib/http";
import { removeForm } from "@/lib/standard-forms";

/** Stop using a file as a standard form. The file itself stays. */
export const DELETE = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    if (!isUuid(id)) throw notFound("Standard form");
    await withOrg(ctx.org.id, async (db) => {
      const type = await removeForm(db, id);
      await audit(db, ctx.org.id, ctx.user.id, "form.removed", type, { formId: id });
    });
    return json({ ok: true });
  },
  { admin: true },
);
