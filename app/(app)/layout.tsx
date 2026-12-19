import { listUserOrgs, requireOrgPage } from "@/lib/auth";
import { aiMode } from "@/lib/ai";
import { notWalledSql } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { Sidebar } from "@/components/Sidebar";
import { getBilling } from "@/lib/billing";
import { isAdmin } from "@/lib/auth";
import Link from "next/link";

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
  const billing = await getBilling(ctx.org.id);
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
      <div className="main">
        {billing.banner && (
          <div className={`billing-banner ${billing.banner.kind}`} data-testid="billing-banner">
            {billing.banner.text}{" "}
            {isAdmin(ctx.role) ? <Link href="/settings#billing">Billing settings</Link> : <span>Ask your firm&apos;s admin.</span>}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
