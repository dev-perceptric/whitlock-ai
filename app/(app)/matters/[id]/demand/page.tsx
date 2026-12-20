import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { ensureDemand, getMatter, listFacts, specialsTotal } from "@/lib/matters";
import { DemandStudio, type StudioFact } from "@/components/DemandStudio";

export default async function DemandPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const matter = await getMatter(db, id);
    if (!matter) return null;
    const { demand, sections } = await ensureDemand(db, ctx.org.id, ctx.user.id, id);
    return { matter, demand, sections, facts: await listFacts(db, id) };
  });
  if (!data) notFound();
  const { matter, demand, sections, facts } = data;

  const factMap: Record<string, StudioFact> = {};
  for (const f of facts) {
    factMap[f.id] = {
      document_id: f.document_id,
      filename: f.filename,
      page_no: f.page_no,
      quote: f.quote,
      summary: f.summary,
      event_date: f.event_date,
      provider: f.provider,
      kind: f.kind,
    };
  }

  return (
    <div className="page wide">
      <div className="crumbs">
        <Link href="/matters">Matters</Link> / <Link href={`/matters/${matter.id}`}>{matter.title}</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>Demand Studio</h1>
          <div className="sub">
            Draft each section, check the citations against the records, and approve it when it reads right.
          </div>
        </div>
      </div>
      <DemandStudio
        matterId={matter.id}
        vaultId={matter.vault_id}
        sections={sections.map((s) => ({ ...s, updated_at: s.updated_at.toISOString() }))}
        facts={factMap}
        factCount={facts.length}
        amount={demand.amount}
        policyLimit={matter.policy_limit}
        specials={specialsTotal(facts)}
      />
    </div>
  );
}
