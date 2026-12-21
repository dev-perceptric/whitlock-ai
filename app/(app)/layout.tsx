import { listUserOrgs, requireOrgPage } from "@/lib/auth";
import { aiMode } from "@/lib/ai";
import { withOrg } from "@/lib/db";
import { Sidebar } from "@/components/Sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrgPage();
  const orgs = await listUserOrgs(ctx.user.id);
  const matters = await withOrg(ctx.org.id, async (db) => {
    const r = await db.query<{ id: string; title: string }>(
      "SELECT id, title FROM matters WHERE status NOT IN ('settled', 'closed') ORDER BY created_at DESC LIMIT 8",
    );
    return r.rows;
  });
  return (
    <div className="shell">
      <Sidebar orgs={orgs} activeOrg={ctx.org.id} userName={ctx.user.name} demo={aiMode() === "demo"} matters={matters} />
      <div className="main">{children}</div>
    </div>
  );
}
