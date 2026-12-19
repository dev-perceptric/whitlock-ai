import { startTwoStep } from "@/lib/accounts";
import { json, route } from "@/lib/http";

/** A new secret and QR code to scan. Two-step is on only after confirm. */
export const POST = route(async (_req, ctx) => json(await startTwoStep(ctx.user.id, ctx.user.email)), { allowMfaSetup: true, always: true });
