import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { demandDocHtml, ensureDemand, getMatter, listFacts } from "@/lib/matters";
import { HttpError, route } from "@/lib/http";

/** Download the letter as a .doc file that Word and Google Docs can open. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const html = await withOrg(ctx.org.id, async (db) => {
    const matter = await getMatter(db, id);
    if (!matter) throw new HttpError(404, "Matter not found.");
    const { sections } = await ensureDemand(db, ctx.org.id, ctx.user.id, id);
    const facts = await listFacts(db, id);
    await audit(db, ctx.org.id, ctx.user.id, "demand.exported", matter.title, { matterId: id });
    return { file: demandDocHtml(matter, sections, facts, ctx.org.name), name: matter.title };
  });
  const filename = `${html.name.replace(/[^a-z0-9 _-]+/gi, "").trim() || "demand"} demand.doc`;
  return new Response(html.file, {
    headers: {
      "Content-Type": "application/msword; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
});
