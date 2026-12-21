import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { money } from "@/lib/ai";
import {
  demandProgress,
  findGaps,
  getMatter,
  listFacts,
  matterActivity,
  specialsByProvider,
  specialsTotal,
  GAP_DAYS,
  type Activity,
} from "@/lib/matters";
import { sourceHref } from "@/lib/links";
import { prettyDate, timeAgo } from "@/lib/when";
import { Uploader } from "@/components/Uploader";
import { DeleteButton } from "@/components/forms";
import { BuildChronology, EditMatter, FactActions, StatusSelect } from "@/components/MatterTools";
import { Crumbs } from "@/components/Crumbs";
import { Icon, type IconName } from "@/components/Icon";

const TABS: { key: string; label: string; icon: IconName }[] = [
  { key: "chronology", label: "Chronology", icon: "list" },
  { key: "specials", label: "Specials", icon: "dollar" },
  { key: "gaps", label: "Gaps in care", icon: "alert" },
  { key: "documents", label: "Documents", icon: "file" },
];

const KIND_TAG: Record<string, string> = { visit: "blue", bill: "green", injury: "red", event: "yellow" };

function daysUntil(date: string): number {
  const today = new Date();
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.parse(`${date}T00:00:00Z`) - t) / 86_400_000);
}

function describe(a: Activity): { icon: IconName; text: string } {
  const who = a.user_name ?? "Someone";
  const d = a.detail as Record<string, string | number | undefined>;
  switch (a.action) {
    case "matter.created":
      return { icon: "scale", text: `${who} opened the matter` };
    case "matter.updated":
      return { icon: "pen", text: `${who} updated the case details` };
    case "document.uploaded":
      return { icon: "upload", text: `${who} uploaded ${a.target}` };
    case "matter.chronology":
      return { icon: "sparkle", text: `Read ${d.documents} ${d.documents === 1 ? "document" : "documents"} into the chronology (${d.facts} facts)` };
    case "demand.drafted":
      return { icon: "wand", text: `${who} drafted the ${String(d.section ?? "")} section` };
    case "demand.approved":
      return { icon: "check", text: `${who} approved "${a.target}"` };
    case "demand.exported":
      return { icon: "download", text: `${who} downloaded the letter` };
    case "fact.deleted":
      return { icon: "trash", text: `${who} removed a fact from the chronology` };
    default:
      return { icon: "clock", text: `${who}: ${a.action}` };
  }
}

export default async function MatterPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const wanted = (await searchParams).tab;
  const tab = TABS.some((t) => t.key === wanted) ? wanted! : "chronology";
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const matter = await getMatter(db, id);
    if (!matter) return null;
    const facts = await listFacts(db, id);
    const docs = await db.query<{
      id: string;
      filename: string;
      status: string;
      error: string | null;
      page_count: number;
      scan_status: string | null;
      scan_note: string | null;
    }>(
      `SELECT d.id, d.filename, d.status, d.error, d.page_count, s.status AS scan_status, s.note AS scan_note
         FROM documents d LEFT JOIN matter_scans s ON s.document_id = d.id AND s.matter_id = $2
        WHERE d.vault_id = $1 ORDER BY d.created_at`,
      [matter.vault_id, id],
    );
    return { matter, facts, docs: docs.rows, activity: await matterActivity(db, matter), demand: await demandProgress(db, id) };
  });
  if (!data) notFound();
  const { matter, facts, docs, activity, demand } = data;

  const specials = specialsByProvider(facts);
  const total = specialsTotal(facts);
  const gaps = findGaps(facts, matter.incident_date);
  const flagged = facts.filter((f) => f.needs_review).length;
  const pages = docs.reduce((n, d) => n + d.page_count, 0);
  const unread = docs.filter((d) => d.status === "ready" && !d.scan_status).length;
  const solDays = matter.sol_date ? daysUntil(matter.sol_date) : null;
  const counts: Record<string, number> = { chronology: facts.length, specials: specials.length, gaps: gaps.length, documents: docs.length };
  const empty = <span className="muted">Empty</span>;

  const props: { icon: IconName; k: string; v: React.ReactNode }[] = [
    { icon: "user", k: "Client", v: matter.client_name },
    { icon: "status", k: "Status", v: <StatusSelect matterId={matter.id} status={matter.status} /> },
    { icon: "calendar", k: "Date of loss", v: matter.incident_date ? prettyDate(matter.incident_date) : empty },
    {
      icon: "clock",
      k: "Statute of limitations",
      v: matter.sol_date ? (
        <span className="row" style={{ gap: 8 }}>
          {prettyDate(matter.sol_date)}
          <span className={`badge ${solDays! < 90 ? "red" : solDays! < 180 ? "amber" : "green"}`}>
            {solDays! < 0 ? "Passed" : `${solDays} days left`}
          </span>
        </span>
      ) : (
        empty
      ),
    },
    { icon: "pin", k: "State", v: matter.state || empty },
    { icon: "shield", k: "Insurer", v: matter.insurer ? <span className="badge blue">{matter.insurer}</span> : empty },
    { icon: "dollar", k: "Policy limit", v: matter.policy_limit ? <b className="tnum">${money(Number(matter.policy_limit))}</b> : empty },
    { icon: "hash", k: "Claim number", v: matter.claim_number || empty },
  ];

  const steps = [
    { done: !!(matter.insurer && matter.policy_limit), text: "Add the insurer and policy limit" },
    { done: docs.length > 0, text: "Upload medical records and bills" },
    { done: facts.length > 0 && unread === 0, text: "Build the chronology" },
    { done: facts.length > 0 && flagged === 0, text: flagged ? `Check ${flagged} flagged ${flagged === 1 ? "fact" : "facts"}` : "Check flagged facts" },
    { done: demand.total > 0 && demand.drafted === demand.total, text: "Draft every section of the demand" },
    { done: demand.total > 0 && demand.approved === demand.total, text: "Approve each section" },
    { done: demand.exported, text: "Download the letter for Word" },
  ];

  return (
    <div className="page">
      <Crumbs items={[{ label: "Matters", href: "/matters", icon: "folder" }, { label: matter.title, icon: "scale" }]} />

      <span className="page-icon">
        <Icon name="scale" size={44} />
      </span>
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div style={{ minWidth: 0 }}>
          <h1>{matter.title}</h1>
          {matter.incident && <div className="sub">{matter.incident}</div>}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Uploader vaultId={matter.vault_id} compact />
          <BuildChronology matterId={matter.id} unread={unread} />
          <Link className="btn" href={`/matters/${matter.id}/demand`}>
            <Icon name="sparkle" />
            {demand.drafted ? "Open demand" : "Generate demand"}
          </Link>
        </div>
      </div>

      <div className="props">
        {props.map((p) => (
          <div className="prop" key={p.k}>
            <span className="k">
              <Icon name={p.icon} />
              {p.k}
            </span>
            <span className="v">{p.v}</span>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 6 }}>
        <EditMatter matterId={matter.id} values={matter} />
      </div>

      <div className="metrics">
        <span className="metric">
          <Icon name="file" size={17} />
          <b>{docs.length}</b> {docs.length === 1 ? "document" : "documents"} · <b>{pages}</b> pages
        </span>
        <span className="metric">
          <Icon name="list" size={17} />
          <b>{facts.length}</b> facts with citations
        </span>
        <span className={`metric ${flagged ? "warn" : ""}`}>
          <Icon name="flag" size={17} />
          <b>{flagged}</b> to review
        </span>
        <span className="metric">
          <Icon name="dollar" size={17} />
          <b>${money(total)}</b> in specials
        </span>
        <span className={`metric ${gaps.length ? "warn" : ""}`}>
          <Icon name="alert" size={17} />
          <b>{gaps.length}</b> {gaps.length === 1 ? "gap" : "gaps"} in care
        </span>
      </div>

      <nav className="tabs">
        {TABS.map((t) => (
          <Link key={t.key} href={`/matters/${matter.id}?tab=${t.key}`} className={tab === t.key ? "active" : ""} scroll={false}>
            <Icon name={t.icon} />
            {t.label}
            <span className="count">{counts[t.key]}</span>
          </Link>
        ))}
      </nav>

      <div className="tab-body">
        {tab === "chronology" &&
          (facts.length ? (
            <>
              {flagged > 0 && (
                <div className="alert warn" style={{ marginTop: 12 }}>
                  {flagged} {flagged === 1 ? "fact is" : "facts are"} flagged, usually because a date is missing or the quote didn&apos;t
                  match the page exactly. It&apos;s worth a quick look before you draft.
                </div>
              )}
              <div className="table-scroll">
                <table className="grid" style={{ minWidth: 820 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 130 }}><span className="th"><Icon name="calendar" size={14} />Date</span></th>
                      <th style={{ width: 210 }}><span className="th"><Icon name="cross" size={14} />Provider</span></th>
                      <th><span className="th"><Icon name="text" size={14} />Findings and treatment</span></th>
                      <th style={{ width: 90 }}><span className="th"><Icon name="file" size={14} />Source</span></th>
                      <th style={{ width: 70 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {facts.map((f) => (
                      <tr key={f.id} className={f.needs_review ? "flag" : ""}>
                        <td className="tnum nowrap" style={{ color: "var(--ink-2)" }}>
                          {f.event_date ? prettyDate(f.event_date) : <span className="muted">No date</span>}
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{f.provider || <span className="muted">Unknown</span>}</div>
                          <span className={`badge ${KIND_TAG[f.kind]}`} style={{ marginTop: 4, fontSize: 12 }}>{f.kind}</span>
                        </td>
                        <td>
                          {f.summary}
                          {f.amount !== null && !f.summary.includes(money(Number(f.amount))) && <b className="tnum"> · ${money(Number(f.amount))}</b>}
                          {f.quote && f.quote !== f.summary && <div className="quote">“{f.quote}”</div>}
                          {f.needs_review && f.note && (
                            <div className="flag-note">
                              <Icon name="alert" size={13} />
                              {f.note}
                            </div>
                          )}
                        </td>
                        <td>
                          <a className="cite" style={{ margin: 0 }} href={sourceHref(matter.vault_id, f)} title={`${f.filename}, page ${f.page_no ?? "?"}`}>
                            p.{f.page_no ?? "?"}
                          </a>
                          <div className="small muted" style={{ marginTop: 4, maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={f.filename}>
                            {f.filename}
                          </div>
                        </td>
                        <td>
                          <FactActions factId={f.id} needsReview={f.needs_review} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="empty" style={{ marginTop: 16 }}>
              {docs.length
                ? "Your records are uploaded. Choose Build chronology at the top, and the visits and bills will show up here with their page numbers."
                : "No facts yet. Start by uploading the client's medical records and bills with Upload records at the top."}
            </div>
          ))}

        {tab === "specials" &&
          (specials.length ? (
            <div className="table-scroll">
              <table className="grid">
                <thead>
                  <tr>
                    <th><span className="th"><Icon name="cross" size={14} />Provider</span></th>
                    <th><span className="th"><Icon name="calendar" size={14} />Dates of service</span></th>
                    <th className="num">Bills</th>
                    <th className="num">Billed</th>
                  </tr>
                </thead>
                <tbody>
                  {specials.map((s) => (
                    <tr key={s.provider}>
                      <td style={{ fontWeight: 500 }}>{s.provider}</td>
                      <td className="nowrap tnum">{s.first ? (s.first === s.last ? prettyDate(s.first) : `${prettyDate(s.first)} to ${prettyDate(s.last)}`) : <span className="muted">No date</span>}</td>
                      <td className="num">{s.count}</td>
                      <td className="num">${money(s.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Total medical specials</td>
                    <td className="num">${money(total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="empty" style={{ marginTop: 16 }}>No bills found yet. Once you upload billing records and build the chronology, totals by provider show up here.</div>
          ))}

        {tab === "gaps" &&
          (gaps.length ? (
            <>
              <p className="muted small" style={{ marginTop: 14 }}>
                Adjusters often point to long breaks in treatment to argue the injury had healed. It helps to explain each gap in the
                letter, for example a waitlist, travel, or a referral that took time.
              </p>
              <div>
                {gaps.map((g) => (
                  <div className="gap" key={g.from}>
                    <div className="days tnum">{g.days}d</div>
                    <div>
                      <div style={{ fontWeight: 500 }}>
                        No visits from {prettyDate(g.from)} to {prettyDate(g.to)}
                      </div>
                      <div className="muted small">{g.days} days between appointments, longer than the {GAP_DAYS}-day mark</div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="empty" style={{ marginTop: 16 }}>
              {facts.length ? `No gaps longer than ${GAP_DAYS} days. Nice and steady care so far.` : "Gaps in care show up here once the chronology is built."}
            </div>
          ))}

        {tab === "documents" && (
          <div style={{ marginTop: 14 }}>
            <Uploader vaultId={matter.vault_id} />
            {docs.length > 0 && (
              <div className="list" style={{ marginTop: 16 }}>
                {docs.map((d) => (
                  <div className="list-item" key={d.id}>
                    <Icon name="file" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      {d.status === "ready" ? (
                        <Link href={`/vault/${matter.vault_id}/documents/${d.id}`} className="title">
                          {d.filename}
                        </Link>
                      ) : (
                        <span className="title">{d.filename}</span>
                      )}
                      <div className="muted small">
                        {d.page_count} {d.page_count === 1 ? "page" : "pages"}
                        {d.scan_note ? ` · ${d.scan_note}` : ""}
                      </div>
                      {d.error && <div className="small" style={{ color: d.status === "failed" ? "var(--danger)" : "var(--warn)" }}>{d.error}</div>}
                    </div>
                    <span className={`badge ${d.scan_status === "done" ? "green" : d.scan_status === "error" ? "red" : ""}`}>
                      {d.scan_status === "done" ? "In chronology" : d.scan_status === "error" ? "Couldn't read" : d.status === "ready" ? "Not read yet" : d.status}
                    </span>
                    <DeleteButton url={`/api/documents/${d.id}`} confirmText={`Delete "${d.filename}" and its facts?`} />
                  </div>
                ))}
              </div>
            )}
            {facts.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <BuildChronology matterId={matter.id} unread={unread} rebuild />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="two-col">
        <section>
          <h2 className="section-title">
            <Icon name="check" size={17} />
            Next steps
          </h2>
          <div className="checklist">
            {steps.map((s) => (
              <div key={s.text} className={`check-row ${s.done ? "done" : ""}`}>
                <Icon name={s.done ? "check" : "circle"} />
                <span className="text">{s.text}</span>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2 className="section-title">
            <Icon name="clock" size={17} />
            Recent activity
          </h2>
          <div className="activity">
            {activity.length ? (
              activity.map((a, i) => {
                const d = describe(a);
                return (
                  <div className="activity-row" key={i}>
                    <Icon name={d.icon} />
                    <span className="text">{d.text}</span>
                    <span className="when">{timeAgo(a.created_at)}</span>
                  </div>
                );
              })
            ) : (
              <div className="muted small" style={{ padding: "8px 2px" }}>Nothing yet. Uploads, drafts and approvals will show up here.</div>
            )}
          </div>
        </section>
      </div>

      {isAdmin(ctx.role) && (
        <div style={{ marginTop: 48, paddingTop: 16, borderTop: "1px solid var(--line-soft)" }}>
          <DeleteButton
            url={`/api/matters/${matter.id}`}
            confirmText={`Delete "${matter.title}" with all its records, chronology and demand? This can't be undone.`}
            redirectTo="/matters"
            label="Delete matter"
          />
        </div>
      )}
    </div>
  );
}
