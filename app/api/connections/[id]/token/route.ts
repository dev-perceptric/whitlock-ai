import { pickerToken } from "@/lib/connectors";
import { json, route } from "@/lib/http";

/** A short-lived Google token for the Picker that runs in the user's browser. */
export const GET = route<{ id: string }>(async (_req, ctx, { id }) => {
  const token = await pickerToken(ctx.org.id, ctx.user.id, id);
  return json({ token, apiKey: process.env.GOOGLE_API_KEY ?? "", appId: process.env.GOOGLE_APP_ID ?? "" });
});
