import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { checkOrigin, errorResponse } from "@/lib/http";
import { guestSession, spaceOf } from "@/lib/guests";
import { endGuestSession } from "@/lib/spaces";

/** Sign the guest out of this Space on this device. Other Spaces they have open stay open. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const session = await guestSession(spaceOf(req));
    if (session) {
      await endGuestSession(session.token);
      (await cookies()).delete(session.cookie);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
