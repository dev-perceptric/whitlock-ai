import { listUserOrgs, requireOrgPage } from "@/lib/auth";
import { aiMode } from "@/lib/ai";
import { Sidebar } from "@/components/Sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrgPage();
  const orgs = await listUserOrgs(ctx.user.id);
  return (
    <div className="shell">
      <Sidebar orgs={orgs} activeOrg={ctx.org.id} userName={ctx.user.name} demo={aiMode() === "demo"} />
      <div className="main">{children}</div>
    </div>
  );
}
