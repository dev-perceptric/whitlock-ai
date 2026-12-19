import { startSession } from "@/lib/auth";
import { checkOrigin, errorResponse, HttpError, json, readJson, str } from "@/lib/http";
import { createFirmWithOwner } from "@/lib/orgs";
import { seedSample } from "@/lib/onboarding";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readJson(req);
    const firm = str(body.firm, "Firm name", 120);
    const name = str(body.name, "Your name", 120);
    const email = str(body.email, "Email", 200);
    const password = typeof body.password === "string" ? body.password : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email.");
    if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters.");
    if (password.length > 200) throw new HttpError(400, "Password is too long.");
    const result = await createFirmWithOwner({ firm, name, email, password });
    if ("error" in result) throw new HttpError(409, result.error);
    // A new firm starts with the sample Vault. Signup still works if this fails.
    try {
      await seedSample(result.orgId, result.userId);
    } catch (err) {
      console.error("sample vault", err);
    }
    await startSession(result.userId, result.orgId);
    return json({ ok: true });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return json({ error: "An account with this email already exists." }, 409);
    return errorResponse(err);
  }
}
