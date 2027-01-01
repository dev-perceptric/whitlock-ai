import { auditFilter, auditHides, HIDDEN_NOTE, searchAudit } from "@/lib/audit-search";
import { requireFeature } from "@/lib/billing";
import { toCsv } from "@/lib/review";
import { route } from "@/lib/http";

/** The audit log as CSV, with the same filters as the audit page. Admins only. */
export const GET = route(
  async (req, ctx) => {
    await requireFeature(ctx.org.id, "audit_export", "Audit log export");
    const filter = auditFilter(Object.fromEntries(new URL(req.url).searchParams));
    const rows = await searchAudit(ctx.org.id, ctx.user.id, filter, true);
    const csv = toCsv([
      ["When (UTC)", "Who", "Action", "Target", "Detail"],
      ...rows.map((e) => [e.created_at.toISOString(), e.actor, e.action, e.target, JSON.stringify(e.detail)]),
      ...((await auditHides(ctx.org.id, ctx.user.id)) ? [["", "", "", HIDDEN_NOTE, ""]] : []),
    ]);
    return new Response("\uFEFF" + csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="audit-log-${new Date().toISOString().slice(0, "yyyy-mm-dd".length)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  },
  { admin: true },
);
