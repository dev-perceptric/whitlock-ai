import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Download } from "lucide-react";
import { vaultAccess } from "@/lib/access";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { issuesOf, isRecordsVault, latestRun, listEntities, listFacts, showDate, vaultReadingNote } from "@/lib/facts";
import { getVault } from "@/lib/vaults";
import { EmptyState } from "@/components/EmptyState";
import { AskFacts, EntityList, FactsTable, ReadFactsButton, SourceLink } from "@/components/Facts";
import { Refresher } from "@/components/Refresher";

export const metadata = { title: "Facts · Whitlock" };

const VIEWS = ["table", "timeline", "people", "ask"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { table: "Events", timeline: "Timeline", people: "People and organizations", ask: "Who knew what, when" };
const YEAR_LEN = 4;

export default async function FactsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; person?: string; issue?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const view: View = VIEWS.find((v) => v === sp.view) ?? "table";
  const person = sp.person ?? "";
  const issue = sp.issue ?? "";
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault) return null;
    const access = await vaultAccess(db, ctx.user.id, id);
    if (!access.see) return null;
    return {
      vault,
      access,
      entities: await listEntities(db, id),
      facts: await listFacts(db, id, { person, issue }),
      issues: await issuesOf(db, id),
      run: await latestRun(db, id),
      medical: await isRecordsVault(db, id),
    };
  });
  if (!data) notFound();
  const { vault, access, entities, facts, issues, run, medical } = data;
  const canEdit = access.edit && !access.closed;
  const running = run?.status === "running";
  const cost = medical && canEdit && !running ? await vaultReadingNote(ctx.org.id, id) : "";
  const plain = JSON.parse(JSON.stringify(facts));
  const filterQs = new URLSearchParams({ ...(person ? { person } : {}), ...(issue ? { issue } : {}) }).toString();
  const href = (v: View) => `/vault/${id}/facts?${new URLSearchParams({ view: v, ...(person ? { person } : {}), ...(issue ? { issue } : {}) })}`;
  const years = facts.reduce<{ year: string; items: typeof facts }[]>((acc, f) => {
    const year = f.happened_on ? f.happened_on.slice(0, YEAR_LEN) : "Undated";
    const last = acc[acc.length - 1];
    return last && last.year === year ? [...acc.slice(0, -1), { year, items: [...last.items, f] }] : [...acc, { year, items: [f] }];
  }, []);

  return (
    <div className="page" style={{ maxWidth: 1240 }}>
      {running && <Refresher />}
      <div className="topbar">
        <div className="crumb">
          <Link href={`/vault/${id}`} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href={`/vault/${id}`}>{vault.name}</Link>
          <ChevronRight size={14} />
          <span className="here">Facts</span>
        </div>
        <span className="spacer" />
        <a className="btn secondary" href={`/api/vaults/${id}/facts/chronology${filterQs ? `?${filterQs}` : ""}`} data-testid="facts-export">
          <Download size={15} /> Word chronology
        </a>
        {canEdit && <ReadFactsButton vaultId={id} running={running} label={run ? "Read new files" : "Read files"} />}
      </div>
      <div className="title-row">
        <h1 className="title">Facts</h1>
        <span className="title-meta">
          {facts.length} events · {entities.length} people and organizations
        </span>
      </div>
      <p className="lede">People, organizations and dated events from this Vault&apos;s files. Each one links to the quote it comes from.</p>
      {cost && (
        <div className="muted small" data-testid="reading-note">
          {cost}
        </div>
      )}
      {run && running && (
        <div className="alert info" data-testid="facts-running">
          Reading files: {run.files_done} of {run.files_total || "?"}. This page updates on its own.
        </div>
      )}
      {run?.status === "failed" && <div className="alert error">The last read had a problem. {run.error}</div>}

      <div className="tabs">
        {VIEWS.map((v) => (
          <Link key={v} href={href(v)} className={view === v ? "on" : ""} data-testid={`facts-tab-${v}`}>
            {VIEW_LABEL[v]}
          </Link>
        ))}
      </div>

      {(view === "table" || view === "timeline") && (
        <form className="fact-filters" method="get" data-testid="facts-filter">
          <input type="hidden" name="view" value={view} />
          <select name="person" defaultValue={person} aria-label="Person">
            <option value="">Everyone</option>
            {entities.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <select name="issue" defaultValue={issue} aria-label="Issue">
            <option value="">Every issue</option>
            {issues.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
          <button type="submit" className="btn secondary sm">
            Filter
          </button>
          {(person || issue) && (
            <Link href={`/vault/${id}/facts?view=${view}`} className="small">
              Clear
            </Link>
          )}
        </form>
      )}

      {view === "table" && <FactsTable vaultId={id} facts={plain} canEdit={canEdit} medical={medical} />}
      {view === "timeline" &&
        (facts.length === 0 ? (
          <EmptyState figure="timeline" title="No events" />
        ) : (
          <ol className="timeline" data-testid="timeline">
            {years.flatMap((y) => [
              <li key={`y-${y.year}`} className="tl-year">
                {y.year}
              </li>,
              ...y.items.map((f) => (
                <li key={f.id} data-testid="timeline-item">
                  <div className="tl-date">{showDate(f)}</div>
                  <div>{f.description}</div>
                  <div className="small muted">
                    {f.people.join(", ")}
                    {f.people.length > 0 && " · "}
                    <SourceLink vaultId={id} f={f} />
                  </div>
                </li>
              )),
            ])}
          </ol>
        ))}
      {view === "people" && <EntityList vaultId={id} entities={JSON.parse(JSON.stringify(entities))} canEdit={canEdit} />}
      {view === "ask" && <AskFacts vaultId={id} />}
    </div>
  );
}
