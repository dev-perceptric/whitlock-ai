import { addinHome, revokeToken } from "@/lib/addin";
import { json } from "@/lib/http";
import { wordRoute } from "@/lib/word-route";

/** Who is signed in, plus their Vaults and Library prompts. */
export const GET = wordRoute(async (_req, ctx) => json(await addinHome(ctx)));

/** Sign out of the add-in. */
export const DELETE = wordRoute(async (_req, ctx) => {
  await revokeToken(ctx.tokenHash);
  return json({ ok: true });
});
