import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, FileText } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { getDocumentSet } from "@/lib/document-set";
import { HttpError } from "@/lib/errors";
import { getVault } from "@/lib/vaults";
import { Refresher } from "@/components/Refresher";

export const metadata = { title: "Document set · Whitlock" };

const ROLE_LABEL: Record<string, string> = { buyer: "Buyer", seller: "Seller", company: "Company", other: "Party" };

export default async function DocumentSetPage({ params }: { params: Promise<{ id: string; setId: string }> }) {
  const { id, setId } = await params;
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault) return null;
    try {
      const set = await getDocumentSet(db, ctx.user.id, setId);
      return set.vault_id === id ? { vault, set } : null;
    } catch (err) {
      if (err instanceof HttpError) return null;
      throw err;
    }
  });
  if (!data) notFound();
  const { vault, set } = data;
  const deal = set.deal;
  const back = set.term_sheet_id ? `/vault/${vault.id}/documents/${set.term_sheet_id}` : `/vault/${vault.id}`;
  return (
    <div className="page" style={{ maxWidth: 980 }}>
      {set.status === "running" && <Refresher />}
      <div className="topbar">
        <div className="crumb">
          <Link href={back} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href={`/vault/${vault.id}`}>{vault.name}</Link>
          <ChevronRight size={14} />
          {set.term_sheet && (
            <>
              <Link href={back}>{set.term_sheet}</Link>
              <ChevronRight size={14} />
            </>
          )}
          <span className="here">Document set</span>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">Document set</h1>
      </div>
      <p className="lede">The purchase agreement, disclosure schedules, officer&apos;s certificate and board consent, drafted from the term sheet with the same names and defined terms.</p>

      {set.status === "running" && (
        <div className="card" data-testid="set-running">
          <p className="muted">Drafting. This page updates on its own.</p>
        </div>
      )}
      {set.status === "failed" && (
        <div className="card error-text" data-testid="set-failed">
          {set.error ?? "Drafting failed."}
        </div>
      )}

      {deal.parties && (
        <section className="card set-deal" data-testid="set-deal">
          <h2 className="card-title">{deal.dealType}</h2>
          <dl className="set-terms">
            {deal.parties.map((p) => (
              <div key={p.name}>
                <dt>{ROLE_LABEL[p.role] ?? "Party"}</dt>
                <dd>
                  {p.name}
                  {p.entity ? `, ${p.entity}` : ""} <span className="muted">(the &quot;{p.defined}&quot;)</span>
                </dd>
              </div>
            ))}
            {deal.price && (
              <div>
                <dt>Purchase Price</dt>
                <dd>{deal.price}</dd>
              </div>
            )}
            {deal.closingDate && (
              <div>
                <dt>Closing Date</dt>
                <dd>{deal.closingDate}</dd>
              </div>
            )}
            {deal.governingLaw && (
              <div>
                <dt>Governing Law</dt>
                <dd>{deal.governingLaw}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {set.drafts.length > 0 && (
        <section className="card" data-testid="set-drafts">
          <h2 className="card-title">Drafts</h2>
          <ul className="set-drafts">
            {set.drafts.map((d) => (
              <li key={d.kind} data-testid="set-draft">
                <FileText size={15} />
                {d.documentId ? <Link href={`/vault/${vault.id}/documents/${d.documentId}`}>{d.filename}</Link> : <span>{d.filename}</span>}
                {d.error && <span className="error-text small">{d.error}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {set.status === "done" && (
        <section className="card" data-testid="set-check">
          <h2 className="card-title">Names and defined terms</h2>
          {set.problems.length === 0 ? (
            <p className="set-ok">
              <CheckCircle2 size={15} /> Every draft uses the same party names and defined terms.
            </p>
          ) : (
            <ul className="set-problems">
              {set.problems.map((p, i) => (
                <li key={i} data-testid="set-problem">
                  <AlertTriangle size={14} /> <strong>{p.document}:</strong> {p.problem}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
