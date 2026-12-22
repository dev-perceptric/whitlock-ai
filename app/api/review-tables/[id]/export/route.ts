import { notFound, route } from "@/lib/http";
import { exportTable } from "@/lib/review-export";

/** Download the table: Excel by default, or CSV with ?format=csv. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const file = await exportTable(ctx.org.id, ctx.user.id, id, format);
  if (!file) throw notFound("Table");
  return new Response(Buffer.from(file.body), {
    headers: { "Content-Type": file.type, "Content-Disposition": `attachment; filename="${file.filename}"`, "Cache-Control": "private, no-store" },
  });
});
