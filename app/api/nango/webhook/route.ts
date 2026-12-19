import { appUrl } from "@/lib/accounts";
import { handleWebhook, validSignature } from "@/lib/nango";

const UNAUTHORIZED = 401;
const BAD_REQUEST = 400;
const BODY_MAX = 100_000;

function parseJson(body: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(body);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Signed messages from Nango Cloud: new, refreshed, broken and deleted connections. Unsigned or forged ones get 401. */
export async function POST(req: Request): Promise<Response> {
  const body = await req.text();
  if (body.length > BODY_MAX || !validSignature(body, req.headers.get("x-nango-hmac-sha256"))) {
    return Response.json({ error: "Bad signature." }, { status: UNAUTHORIZED });
  }
  const hook = parseJson(body);
  if (!hook) return Response.json({ error: "Bad body." }, { status: BAD_REQUEST });
  const done = await handleWebhook(hook, appUrl(req));
  return Response.json({ ok: true, done });
}
