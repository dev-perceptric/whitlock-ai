import { fileResponse, route } from "@/lib/http";
import { toCsv } from "@/lib/review";
import { usageReport, type UseLine } from "@/lib/usage-report";

const BOM = "\uFEFF";
const CENTS = 4;

/** One month's AI use as a spreadsheet file. */
export const GET = route(
  async (req, ctx) => {
    const r = await usageReport(ctx.org.id, ctx.user.id, new URL(req.url).searchParams.get("month") ?? "");
    const rows = (split: string, list: UseLine[]) => list.map((x) => [split, x.name, x.note, String(x.calls), String(x.tokens), x.cost === null ? "" : x.cost.toFixed(CENTS)]);
    const csv = toCsv([["Split by", "Name", "Detail", "Requests", "Tokens", "Estimated cost (USD)"], ...rows("Matter", r.matters), ...rows("Person", r.people), ...rows("Kind of work", r.kinds)]);
    return fileResponse(Buffer.from(BOM + csv), `AI use ${r.month.slice(0, "yyyy-mm".length)}.csv`, "text/csv");
  },
  { admin: true, always: true },
);
