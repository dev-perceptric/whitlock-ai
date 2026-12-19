import { appUrl, checkEmail, createMemberInvite } from "@/lib/accounts";
import { emailConfigured } from "@/lib/email";
import { json, readJson, route, str } from "@/lib/http";

const NAME_MAX = 120;

/**
 * Invite a member by email. They set their own password from the link.
 * Without an email service the link is returned so the admin can send it.
 */
export const POST = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const email = checkEmail(body.email);
    const name = str(body.name, "Name", NAME_MAX, false);
    const role = body.role === "admin" ? "admin" : "member";
    const invite = await createMemberInvite(ctx.org.id, ctx.org.name, { id: ctx.user.id, name: ctx.user.name }, { email, name, role }, appUrl(req));
    return json({ ok: true, inviteId: invite.id, emailed: invite.emailed, link: invite.emailed ? null : invite.link, emailConfigured: emailConfigured() });
  },
  { admin: true },
);
