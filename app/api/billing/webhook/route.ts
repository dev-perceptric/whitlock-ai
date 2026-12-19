import { handleWebhook } from "@/lib/billing";

const BAD_REQUEST = 400;
const SERVER_ERROR = 500;

/** Stripe calls this. The signature is checked against STRIPE_WEBHOOK_SECRET. */
export async function POST(req: Request) {
  const body = await req.text();
  try {
    const ok = await handleWebhook(body, req.headers.get("stripe-signature") ?? "");
    if (!ok) return new Response("Bad signature", { status: BAD_REQUEST });
    return Response.json({ received: true });
  } catch (err) {
    console.error("Stripe webhook failed", err);
    return new Response("Webhook error", { status: SERVER_ERROR });
  }
}
