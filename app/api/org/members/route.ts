import { hashPassword, normalizeEmail } from "@/lib/auth";
import { withOrg, withTx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { HttpError, json, readJson, route, str } from "@/lib/http";

/**
 * Add a member. If the email has no account yet, one is created with the
 * temporary password the admin gives (they share it with the person).
 */
export const POST = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const email = normalizeEmail(str(body.email, "Email", 200));
    const name = str(body.name, "Name", 120, false);
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role === "admin" ? "admin" : "member";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a valid email.");

    const result = await withTx(async (db) => {
      const existing = await db.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [email]);
      let userId = existing.rows[0]?.id;
      let created = false;
      if (!userId) {
        if (!name) throw new HttpError(400, "Name is required for a new account.");
        if (password.length < 8) throw new HttpError(400, "Temporary password must be at least 8 characters.");
        const u = await db.query<{ id: string }>(
          "INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id",
          [email, name, await hashPassword(password)],
        );
        userId = u.rows[0].id;
        created = true;
      }
      const m = await db.query(
        "INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [ctx.org.id, userId, role],
      );
      if (m.rowCount === 0) throw new HttpError(409, "This person is already a member.");
      return { userId, created };
    });
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "member.added", email, { role }));
    return json({ ok: true, created: result.created });
  },
  { admin: true },
);
