import { listUserOrgs, requireOrgPage } from "@/lib/auth";
import { firmAiMode } from "@/lib/firm-ai";
import { notWalledSql } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { Sidebar } from "@/components/Sidebar";
import { unreadCount } from "@/lib/notifications";
import { reviewWaiting } from "@/lib/review-team";
import { getBilling } from "@/lib/billing";
import { closingInfo } from "@/lib/data-controls";
import { isAdmin } from "@/lib/auth";
import Link from "next/link";
import { ConfirmHost } from "@/components/Confirm";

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
  const closing = await closingInfo(ctx.org.id);
  const [forYou, unread] = await withOrg(ctx.org.id, async (db) => [await reviewWaiting(db, ctx.user.id), await unreadCount(db, ctx.user.id)]);
  return (
    <div className="shell">
      <Sidebar
        orgs={orgs}
        activeOrg={ctx.org.id}
        userName={ctx.user.name}
        userEmail={ctx.user.email}
        demo={(await firmAiMode(ctx.org.id)) === "demo"}
        recents={recents}
        badges={{ "/review": forYou }}
        unread={unread}
      />
      <div className="main">
        {closing && (
          <div className="billing-banner error" data-testid="closing-banner">
            {ctx.org.name} is being closed and will be deleted on {closing.deleteAfter.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. Files stay
            readable until then.{" "}
            {ctx.role === "owner" ? <Link href="/settings#data">Keep the firm</Link> : <span>Ask the firm&apos;s owner if this is a mistake.</span>}
          </div>
        )}
        {billing.banner && (
          <div className={`billing-banner ${billing.banner.kind}`} data-testid="billing-banner">
            {billing.banner.text}{" "}
            {isAdmin(ctx.role) ? <Link href="/settings#billing">Billing settings</Link> : <span>Ask your firm&apos;s admin.</span>}
          </div>
        )}
        {children}
      </div>
      <ConfirmHost />
    </div>
  );
}
