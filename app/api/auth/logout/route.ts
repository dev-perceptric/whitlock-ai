import { endSession } from "@/lib/auth";
import { checkOrigin, errorResponse, json } from "@/lib/http";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    await endSession();
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
