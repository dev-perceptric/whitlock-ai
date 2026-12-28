import { verifyStripeSignature } from "@/lib/billing";

const BAD_REQUEST = 400;
// Matches "email.bounced". Rejects "email.delivered".
// https://regex101.com/?regex=%5Eemail%5C.(bounced%7Ccomplained%7Csuppressed%7Cfailed)%24&testString=email.bounced
const LOST = /^email\.(bounced|complained|suppressed|failed)$/;

/**
 * Claritia calls this when an email bounced, was marked as spam or could not be sent. The address stays in Claritia's
 * Logs; only the email's id goes in ours. Claritia signs the way Stripe does, with CLARITIA_WEBHOOK_SECRET.
 */
export async function POST(req: Request) {
  const body = await req.text();
  const secret = process.env.CLARITIA_WEBHOOK_SECRET;
  if (!secret || !verifyStripeSignature(body, req.headers.get("claritia-signature") ?? "", secret)) return new Response("Bad signature", { status: BAD_REQUEST });
  try {
    const event = JSON.parse(body) as { type?: string; data?: { id?: string } };
    if (LOST.test(event.type ?? "")) console.error(`An email did not arrive: ${event.type}, Claritia id ${event.data?.id ?? "unknown"}`);
  } catch {
    return new Response("Bad event", { status: BAD_REQUEST });
  }
  return Response.json({ received: true });
}
