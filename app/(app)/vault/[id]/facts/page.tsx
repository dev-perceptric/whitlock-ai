import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartNoAxesGantt, CircleDollarSign, Download, MessageCircleQuestion, Quote, Rows3, UsersRound, X } from "lucide-react";
import { vaultAccess } from "@/lib/access";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { issuesOf, isRecordsVault, latestRun, listEntities, listFacts, showDate, vaultReadingNote } from "@/lib/facts";
import { shortText } from "@/lib/short-text";
import { getVault, vaultCounts } from "@/lib/vaults";
import { Crumbs } from "@/components/Crumbs";
import { EmptyState } from "@/components/EmptyState";
import { AddFact, AskFacts, EntityList, FactsTable, ReadFactsButton, SourceLink } from "@/components/Facts";
import { Meta, MetaItem } from "@/components/Meta";
import { Refresher } from "@/components/Refresher";
import { Select } from "@/components/Select";
import { VaultTabs } from "@/components/VaultTabs";

export const metadata = { title: "Facts · Whitlock" };

const VIEWS = ["table", "timeline", "people", "ask"] as const;
type View = (typeof VIEWS)[number];
const VIEW_LABEL: Record<View, string> = { table: "Events", timeline: "Timeline", people: "People", ask: "Who knew what, when" };
const VIEW_ICON: Record<View, typeof Rows3> = { table: Rows3, timeline: ChartNoAxesGantt, people: UsersRound, ask: MessageCircleQuestion };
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
      counts: await vaultCounts(db, id),
    };
  });
  if (!data) notFound();
  const { vault, access, entities, facts, issues, run, medical, counts } = data;
  const canEdit = access.edit && !access.closed;
  const running = run?.status === "running";
  const listed = view === "table" || view === "timeline";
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
      <div className="topbar wrap">
        <Crumbs path={[{ href: "/vault", label: "Vaults" }]} />
        <span className="spacer" />
        <a className="btn secondary" href={`/api/vaults/${id}/facts/chronology${filterQs ? `?${filterQs}` : ""}`} data-testid="facts-export">
          <Download size={15} /> Word chronology
        </a>
        {canEdit && <ReadFactsButton vaultId={id} running={running} label={run ? "Read new files" : "Read files"} />}
      </div>
      <div className="title-row">
        <h1 className="title">{vault.name}</h1>
      </div>
      <Meta className="page-meta">
        <MetaItem icon={Quote} label="Sources">
          Each fact links to the quote it comes from
        </MetaItem>
        {cost && (
          <span className="meta-item" data-testid="reading-note">
            <CircleDollarSign size={14} aria-hidden /> {cost}
          </span>
        )}
      </Meta>
      <VaultTabs vaultId={id} on="facts" counts={counts} />
      {run && running && (
        <div className="alert info" data-testid="facts-running">
          Reading files: {run.files_done} of {run.files_total || "?"}. This page updates on its own.
        </div>
      )}
      {run?.status === "failed" && <div className="alert error">The last read had a problem. {run.error}</div>}

      <div className="row facts-bar">
        <nav className="seg" aria-label="Show facts as">
          {VIEWS.map((v) => {
            const Icon = VIEW_ICON[v];
            return (
              <Link key={v} href={href(v)} className={view === v ? "on" : ""} aria-current={view === v ? "page" : undefined} data-testid={`facts-tab-${v}`}>
                <Icon size={14} /> {VIEW_LABEL[v]}
              </Link>
            );
          })}
        </nav>
        {listed && facts.length + entities.length > 0 && (
          <form className="fact-filters" method="get" data-testid="facts-filter">
            <input type="hidden" name="view" value={view} />
            <Select submits name="person" defaultValue={person} aria-label="Person" options={[{ value: "", label: "Everyone" }, ...entities.map((e) => ({ value: e.id, label: e.name }))]} />
            {issues.length > 0 && <Select submits name="issue" defaultValue={issue} aria-label="Issue" options={[{ value: "", label: "Every issue" }, ...issues.map((i) => ({ value: i, label: i }))]} />}
            {(person || issue) && (
              <Link href={`/vault/${id}/facts?view=${view}`} className="icon-btn" aria-label="Clear the filter" title="Clear">
                <X size={16} />
              </Link>
            )}
          </form>
        )}
        <span className="spacer" />
        {view === "table" && canEdit && <AddFact vaultId={id} medical={medical} />}
      </div>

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
                  <div>{shortText(f)}</div>
                  <Meta>
                    {f.people.length > 0 && (
                      <MetaItem icon={UsersRound} label="People">
                        {f.people.join(", ")}
                      </MetaItem>
                    )}
                    <SourceLink vaultId={id} f={f} />
                  </Meta>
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
