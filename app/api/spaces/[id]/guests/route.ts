import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { emailConfigured, escapeHtml, sendEmail } from "@/lib/email";
import { createInvite, guestInput, INVITE_DAYS, logActivity, requireOpenSpace, requireSpace, revokeGuest } from "@/lib/spaces";
import { json, readJson, route } from "@/lib/http";

function appUrl(req: Request): string {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, "");
}

/**
 * Invite a guest by email (or send a fresh link to one already invited).
 * Without an email service the link is returned so the user can send it.
 */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const input = guestInput(await readJson(req));
  const { space, guestId } = await withOrg(ctx.org.id, async (db) => {
    const s = await requireOpenSpace(db, ctx.user.id, id);
    const r = await db.query<{ id: string }>(
      `INSERT INTO space_guests (org_id, space_id, email, name, invited_by) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (space_id, email) DO UPDATE SET status = CASE WHEN space_guests.status = 'revoked' THEN 'invited' ELSE space_guests.status END,
         name = COALESCE(NULLIF(EXCLUDED.name, ''), space_guests.name), invited_by = EXCLUDED.invited_by
       RETURNING id`,
      [ctx.org.id, id, input.email, input.name, ctx.user.id],
    );
    await logActivity(db, ctx.org.id, id, { userId: ctx.user.id }, "guest.invited", input.email);
    await audit(db, ctx.org.id, ctx.user.id, "space.guest_invited", s.name, { spaceId: id, email: input.email });
    return { space: s, guestId: r.rows[0].id };
  });
  const token = await createInvite(ctx.org.id, id, guestId);
  const link = `${appUrl(req)}/invite/${token}`;
  const emailed = await sendEmail({
    to: input.email,
    subject: `${ctx.org.name} shared "${space.name}" with you`,
    text: `${ctx.user.name} at ${ctx.org.name} invited you to the Space "${space.name}".\n\nOpen it here: ${link}\n\nThe link works once and expires in ${INVITE_DAYS} days.`,
    html: `<p>${escapeHtml(ctx.user.name)} at ${escapeHtml(ctx.org.name)} invited you to the Space <b>${escapeHtml(space.name)}</b>.</p>
<p><a href="${link}">Open the Space</a></p><p>The link works once and expires in ${INVITE_DAYS} days.</p>`,
  });
  return json({ guestId, emailed, link: emailed ? null : link, emailConfigured: emailConfigured() });
});

/** Revoke a guest (?guestId=...). They get a 404 at once. */
export const DELETE = route<{ id: string }>(async (req, ctx, { id }) => {
  const guestId = new URL(req.url).searchParams.get("guestId") ?? "";
  await withOrg(ctx.org.id, async (db) => {
    const space = await requireSpace(db, ctx.user.id, id);
    await revokeGuest(db, ctx.org.id, id, guestId, ctx.user.id);
    await audit(db, ctx.org.id, ctx.user.id, "space.guest_revoked", space.name, { spaceId: id, guestId });
  });
  return json({ ok: true });
});
