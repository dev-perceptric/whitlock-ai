import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { inboxProblem, listInbox } from "@/lib/inbox-triage";
import { InboxTriage } from "@/components/InboxTriage";

export const metadata = { title: "Inbox · Whitlock" };

export default async function InboxPage() {
  const ctx = await requireOrgPage();
  const { items, connected, problem } = await withOrg(ctx.org.id, async (db) => ({
    items: await listInbox(db, ctx.user.id),
    connected: (await db.query("SELECT 1 FROM connections WHERE user_id = $1 AND provider = 'microsoft'", [ctx.user.id])).rows.length > 0,
    problem: await inboxProblem(db, ctx.user.id),
  }));
  return (
    <div className="page">
      <div className="title-row">
        <h1 className="title">Inbox</h1>
      </div>
      <InboxTriage initial={JSON.parse(JSON.stringify(items))} connected={connected} problem={problem} />
    </div>
  );
}
