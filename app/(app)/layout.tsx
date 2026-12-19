import { listUserOrgs, requireOrgPage } from "@/lib/auth";
import { aiMode } from "@/lib/ai";
import { notWalledSql } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { Sidebar } from "@/components/Sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrgPage();
  const orgs = await listUserOrgs(ctx.user.id);
  const recents = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; title: string }>(
        `SELECT id, title FROM chats WHERE user_id = $1 AND ${notWalledSql("matter_id", "$1")} ORDER BY updated_at DESC LIMIT 8`,
        [ctx.user.id],
      )
    ).rows,
  );
  return (
    <div className="shell">
      <Sidebar
        orgs={orgs}
        activeOrg={ctx.org.id}
        userName={ctx.user.name}
        userEmail={ctx.user.email}
        demo={aiMode() === "demo"}
        recents={recents}
      />
      <div className="main">{children}</div>
    </div>
  );
}
