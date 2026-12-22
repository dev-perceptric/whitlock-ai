import Link from "next/link";
import { notFound } from "next/navigation";
import { Bell, CalendarClock, Hourglass } from "lucide-react";
import { vaultAccess } from "@/lib/access";
import { requireOrgPage } from "@/lib/auth";
import { vaultTerms } from "@/lib/contract-terms";
import { query, withOrg } from "@/lib/db";
import { getVault, vaultCounts } from "@/lib/vaults";
import { TermsTable, TrackContracts } from "@/components/ContractTracking";
import { Crumbs } from "@/components/Crumbs";
import { Meta, MetaItem } from "@/components/Meta";
import { VaultTabs } from "@/components/VaultTabs";

export default async function VaultTermsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault) return null;
    const access = await vaultAccess(db, ctx.user.id, id);
    if (!access.see) return null;
    const on = (await db.query<{ tracks_contracts: boolean }>("SELECT tracks_contracts FROM vaults WHERE id = $1", [id])).rows[0]?.tracks_contracts ?? false;
    const waiting = (await query<{ n: number }>("SELECT count(*)::int AS n FROM jobs WHERE kind = 'contract-terms' AND org_id = $1 AND status IN ('queued', 'running')", [ctx.org.id]))[0].n;
    return { vault, access, on, waiting, terms: await vaultTerms(db, id), counts: await vaultCounts(db, id) };
  });
  if (!data) notFound();
  const { vault, access, on, waiting, terms, counts } = data;
  return (
    <div className="page">
      <div className="topbar wrap">
        <Crumbs path={[{ href: "/vault", label: "Vaults" }]} />
        <span className="spacer" />
        <Link className="btn secondary" href="/dates">
          <CalendarClock size={15} /> Dates from every Vault
        </Link>
      </div>
      <div className="title-row">
        <h1 className="title">{vault.name}</h1>
      </div>
      <Meta className="page-meta">
        {on && (
          <MetaItem icon={Bell} label="Alerts">
            Alerts go out 90, 30 and 7 days before each date
          </MetaItem>
        )}
        {waiting > 0 && (
          <MetaItem icon={Hourglass} label="Still being read">
            {waiting} {waiting === 1 ? "file" : "files"} still being read
          </MetaItem>
        )}
      </Meta>
      <VaultTabs vaultId={vault.id} on="dates" counts={counts} />
      {!on && (
        <div className="alert warn row track-off">
          <span>Tracking is off, so new files aren&apos;t read and no alerts go out.</span>
          {access.manage && <TrackContracts vaultId={vault.id} on={on} />}
        </div>
      )}
      <TermsTable terms={terms} canEdit={access.edit} />
    </div>
  );
}
