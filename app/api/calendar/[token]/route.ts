import { appUrl } from "@/lib/accounts";
import { calendarFor } from "@/lib/date-alerts";

const NOT_FOUND = 404;
const TOKEN_MAX = 100;

/** A person's private calendar feed (iCal). Calendar apps fetch it without signing in, so the long random link is the key. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params;
  const body = token.length <= TOKEN_MAX ? await calendarFor(token, appUrl(req)) : null;
  if (!body) return new Response("Calendar not found.", { status: NOT_FOUND, headers: { "Cache-Control": "no-store" } });
  return new Response(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="whitlock-dates.ics"', "Cache-Control": "private, no-store" },
  });
}
