import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { listInbox } from "@/lib/inbox-triage";
import { InboxTriage } from "@/components/InboxTriage";

export const metadata = { title: "Inbox · Whitlock" };

export default async function InboxPage() {
  const ctx = await requireOrgPage();
  const { items, conn } = await withOrg(ctx.org.id, async (db) => ({
    items: await listInbox(db, ctx.user.id),
    conn: (
      await db.query<{ status: string; last_error: string | null }>("SELECT status, last_error FROM connections WHERE user_id = $1 AND provider = 'microsoft'", [ctx.user.id])
    ).rows[0],
  }));
  return (
    <div className="page">
      <div className="title-row">
        <h1 className="title">Inbox</h1>
      </div>
      <p className="lede">Each day Whitlock reads your new Microsoft 365 email, lists the messages that need action under their matter, and adds deadlines to Key dates.</p>
      <InboxTriage initial={JSON.parse(JSON.stringify(items))} connected={Boolean(conn)} problem={conn?.last_error ?? null} />
    </div>
  );
}
