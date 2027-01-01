import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { openDemand } from "@/lib/demand";
import { injuryView } from "@/lib/injury";
import { getMatter } from "@/lib/matters";
import { DemandStudio } from "@/components/DemandStudio";

export const metadata = { title: "Demand letter · Whitlock" };
export const maxDuration = 300;

export default async function DemandPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrgPage();
  const { id } = await params;
  const data = await withOrg(ctx.org.id, async (db) => {
    const matter = await getMatter(db, id);
    const { view } = matter ? await injuryView(db, ctx.user.id, matter.id) : { view: null };
    if (!matter || !view) return null;
    return { matter, view, demand: await openDemand(db, ctx.org.id, ctx.user.id, matter.id) };
  });
  if (!data) notFound();
  const { matter, view, demand } = data;
  return (
    <DemandStudio
      matterId={matter.id}
      matterName={matter.name}
      vaultId={view.injury.vault_id ?? ""}
      sections={demand.sections}
      amount={demand.amount}
      policyLimit={view.injury.policy_limit}
      specialsTotal={view.records?.total ?? 0}
      factCount={view.records?.count ?? 0}
      unchecked={view.records?.toCheck ?? 0}
      undated={view.records?.undated ?? 0}
      versions={demand.versions}
      canEdit={demand.canEdit}
    />
  );
}
