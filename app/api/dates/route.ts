import { upcomingDates } from "@/lib/contract-terms";
import { isUuid, withOrg } from "@/lib/db";
import { json, route } from "@/lib/http";

const DEFAULT_DAYS = 120;
const MAX_DAYS = 730;

/** Dates coming up in signed contracts the person can see. ?days=120&matter=<id> */
export const GET = route(async (req, ctx) => {
  const url = new URL(req.url);
  const asked = Number(url.searchParams.get("days") ?? DEFAULT_DAYS);
  const days = Number.isFinite(asked) ? Math.min(Math.max(Math.round(asked), 1), MAX_DAYS) : DEFAULT_DAYS;
  const matter = url.searchParams.get("matter");
  const dates = await withOrg(ctx.org.id, (db) => upcomingDates(db, ctx.user.id, { days, matterId: isUuid(matter) ? matter : undefined }));
  return json({ days, dates });
});
