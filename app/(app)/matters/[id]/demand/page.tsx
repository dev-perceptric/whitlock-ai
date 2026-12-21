import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { ensureDemand, getMatter, listFacts, specialsTotal } from "@/lib/matters";
import { DemandStudio, type StudioFact } from "@/components/DemandStudio";
import { Crumbs } from "@/components/Crumbs";

const CONTEXT = 240;

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Cut the page text around the quote, so the source panel can show it in place. */
function excerpt(text: string, quote: string) {
  const words = quote.trim().split(/\s+/).filter(Boolean).slice(0, 80);
  const m = words.length ? new RegExp(words.map(escapeRegex).join("\\s+"), "i").exec(text) : null;
  if (!m) return { before: text.slice(0, CONTEXT * 2).trim() + (text.length > CONTEXT * 2 ? "…" : ""), match: "", after: "", exact: false };
  const start = Math.max(0, m.index - CONTEXT);
  const end = Math.min(text.length, m.index + m[0].length + CONTEXT);
  return {
    before: (start > 0 ? "…" : "") + text.slice(start, m.index),
    match: m[0],
    after: text.slice(m.index + m[0].length, end) + (end < text.length ? "…" : ""),
    exact: true,
  };
}

export default async function DemandPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const matter = await getMatter(db, id);
    if (!matter) return null;
    const { demand, sections } = await ensureDemand(db, ctx.org.id, ctx.user.id, id);
    const facts = await listFacts(db, id);
    // Page text only for the facts the letter cites, to keep the page light.
    const cited = Array.from(new Set(sections.flatMap((s) => s.sources)));
    const pages = await db.query<{ id: string; text: string | null; page_count: number }>(
      `SELECT f.id, p.text, d.page_count
         FROM matter_facts f JOIN documents d ON d.id = f.document_id
         LEFT JOIN document_pages p ON p.document_id = f.document_id AND p.page_no = f.page_no
        WHERE f.id = ANY($1::uuid[])`,
      [cited],
    );
    return { matter, demand, sections, facts, pages: pages.rows };
  });
  if (!data) notFound();
  const { matter, demand, sections, facts, pages } = data;
  const pageById = new Map(pages.map((p) => [p.id, p]));

  const factMap: Record<string, StudioFact> = {};
  for (const f of facts) {
    const p = pageById.get(f.id);
    if (!p) continue; // not cited anywhere
    factMap[f.id] = {
      document_id: f.document_id,
      filename: f.filename,
      page_no: f.page_no,
      page_count: p.page_count,
      quote: f.quote,
      summary: f.summary,
      event_date: f.event_date,
      kind: f.kind,
      ...excerpt(p.text ?? "", f.quote),
    };
  }

  return (
    <div className="page wide">
      <Crumbs
        items={[
          { label: "Matters", href: "/matters", icon: "folder" },
          { label: matter.title, href: `/matters/${matter.id}`, icon: "scale" },
          { label: "Settlement demand", icon: "pen" },
        ]}
      />
      <DemandStudio
        matterId={matter.id}
        vaultId={matter.vault_id}
        clientName={matter.client_name}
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
