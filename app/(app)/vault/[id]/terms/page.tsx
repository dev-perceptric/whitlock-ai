import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { vaultAccess } from "@/lib/access";
import { requireOrgPage } from "@/lib/auth";
import { vaultTerms } from "@/lib/contract-terms";
import { query, withOrg } from "@/lib/db";
import { getVault } from "@/lib/vaults";
import { TermsTable, TrackContracts } from "@/components/ContractTracking";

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
    return { vault, access, on, waiting, terms: await vaultTerms(db, id) };
  });
  if (!data) notFound();
  const { vault, access, on, waiting, terms } = data;
  return (
    <div className="page">
      <div className="topbar">
        <div className="crumb">
          <Link href={`/vault/${vault.id}`} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href="/vault">Vaults</Link>
          <ChevronRight size={14} />
          <Link href={`/vault/${vault.id}`}>{vault.name}</Link>
          <ChevronRight size={14} />
          <span className="here">Key dates</span>
        </div>
        <span className="spacer" />
        <Link className="btn secondary" href="/dates">
          All upcoming dates
        </Link>
        {access.manage && !on && <TrackContracts vaultId={vault.id} on={on} canManage={access.manage} />}
      </div>
      <div className="title-row">
        <h1 className="title">Key dates and obligations</h1>
        <span className="title-meta">
          {terms.length} found{waiting > 0 && ` · ${waiting} file${waiting === 1 ? "" : "s"} still being read`}
        </span>
      </div>
      <p className="lede">Read from each signed contract, with the words it came from. Fix a value and it stays fixed when the file is read again. Alerts go out 90, 30 and 7 days before each date.</p>
      {!on && <div className="alert warn">Tracking is off for this Vault. Turn it on to read new files and send alerts.</div>}
      <TermsTable terms={terms} canEdit={access.edit} />
    </div>
  );
}
