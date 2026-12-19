import { json, readJson, route, str } from "@/lib/http";
import { connectSession } from "@/lib/nango";

/** A short-lived Nango sign-in for one app. The browser opens the link in a pop-up. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  return json(await connectSession(ctx.org.id, { id: ctx.user.id, email: ctx.user.email }, str(body.app, "app", 60)));
});
