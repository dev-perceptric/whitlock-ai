import "server-only";
import { assertWritable } from "./billing";
import { assertSwitchOn, getFirmSettings } from "./orgs";
import { assertCostlyLimit } from "./costly";
import { cache } from "react";
import { cookies } from "next/headers";
import { checkOrigin, errorResponse } from "./http";
import { HttpError } from "./errors";
import { inOrg } from "./usage";
import { guestCookie, guestSignIn, type GuestContext } from "./spaces";

const UNAUTHORIZED = 401;

/** The guest signed in to this Space, or null. Separate from firm sign-in: a guest never gets a firm session. */
export const guestSession = cache(async (spaceId: string) => {
  const jar = await cookies();
  return guestSignIn((name) => jar.get(name)?.value, spaceId);
});

export async function setGuestCookie(spaceId: string, token: string, expires: Date): Promise<void> {
  const jar = await cookies();
  jar.set(guestCookie(spaceId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

/** For guest pages: the guest, when the page's Space is theirs and the firm has Spaces on. Null means the page shows a 404. */
export async function guestForSpace(spaceId: string): Promise<GuestContext | null> {
  const guest = (await guestSession(spaceId))?.guest;
  return guest && (await getFirmSettings(guest.orgId)).spaces ? guest : null;
}

/** Guest API calls name their Space as ?space=<id>. */
export const spaceOf = (req: Request) => new URL(req.url).searchParams.get("space") ?? "";

type GuestHandler<P> = (req: Request, guest: GuestContext, params: P) => Promise<Response>;

/** Wrap a guest API route: checks origin and the guest sign-in, and counts AI use against the firm. */
export function guestRoute<P = Record<string, string>>(handler: GuestHandler<P>) {
  return async (req: Request, routeCtx: { params: Promise<P> }) => {
    try {
      checkOrigin(req);
      const guest = (await guestSession(spaceOf(req)))?.guest;
      if (!guest) throw new HttpError(UNAUTHORIZED, "Please open your invite link again.");
      if (req.method !== "GET") await assertWritable(guest.orgId);
      await assertSwitchOn(guest.orgId, req);
      assertCostlyLimit(req, guest.orgId, `guest:${guest.guestId}`);
      const params = await routeCtx.params;
      return await inOrg(guest.orgId, () => handler(req, guest, params));
    } catch (err) {
      return errorResponse(err, req);
    }
  };
}
