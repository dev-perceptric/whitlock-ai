import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { checkOrigin, errorResponse } from "@/lib/http";
import { GUEST_COOKIE } from "@/lib/guests";
import { endGuestSession } from "@/lib/spaces";

/** Sign the guest out on this device. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const jar = await cookies();
    const token = jar.get(GUEST_COOKIE)?.value;
    if (token) await endGuestSession(token);
    jar.delete(GUEST_COOKIE);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
