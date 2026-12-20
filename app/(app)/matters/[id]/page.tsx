import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { money } from "@/lib/ai";
import { findGaps, getMatter, listFacts, specialsByProvider, specialsTotal, GAP_DAYS } from "@/lib/matters";
import { sourceHref } from "@/lib/links";
import { Uploader } from "@/components/Uploader";
import { DeleteButton } from "@/components/forms";
import { BuildChronology, EditMatter, FactActions, StatusSelect } from "@/components/MatterTools";
import { Icon, type IconName } from "@/components/Icon";

const TABS: { key: string; label: string; icon: IconName }[] = [
  { key: "chronology", label: "Chronology", icon: "timeline" },
  { key: "specials", label: "Specials", icon: "dollar" },
  { key: "gaps", label: "Gaps in care", icon: "gap" },
  { key: "documents", label: "Documents", icon: "file" },
];

function daysUntil(date: string): number {
  const today = new Date();
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((Date.parse(`${date}T00:00:00Z`) - t) / 86_400_000);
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
    return { matter, facts, docs: docs.rows };
  });
  if (!data) notFound();
  const { matter, facts, docs } = data;

  const specials = specialsByProvider(facts);
  const total = specialsTotal(facts);
  const gaps = findGaps(facts, matter.incident_date);
  const flagged = facts.filter((f) => f.needs_review).length;
  const pages = docs.reduce((n, d) => n + d.page_count, 0);
  const unread = docs.filter((d) => d.status === "ready" && !d.scan_status).length;
  const solDays = matter.sol_date ? daysUntil(matter.sol_date) : null;
  const counts: Record<string, number> = { chronology: facts.length, specials: specials.length, gaps: gaps.length, documents: docs.length };

  const props: { icon: IconName; k: string; v: React.ReactNode }[] = [
    { icon: "user", k: "Client", v: matter.client_name },
    { icon: "calendar", k: "Date of loss", v: matter.incident_date ?? "—" },
    { icon: "map", k: "State", v: matter.state || "—" },
    { icon: "shield", k: "Insurer", v: matter.insurer || "—" },
    { icon: "hash", k: "Claim number", v: matter.claim_number || "—" },
    { icon: "dollar", k: "Policy limit", v: matter.policy_limit ? `$${money(Number(matter.policy_limit))}` : "—" },
    {
      icon: "clock",
      k: "Statute of limitations",
      v: matter.sol_date ? (
        <>
          {matter.sol_date}{" "}
          <span className={`badge ${solDays! < 0 ? "red" : solDays! < 90 ? "red" : solDays! < 180 ? "amber" : ""}`}>
            {solDays! < 0 ? "passed" : `${solDays} days left`}
          </span>
        </>
      ) : (
        "—"
      ),
    },
    { icon: "status", k: "Status", v: <StatusSelect matterId={matter.id} status={matter.status} /> },
  ];

  return (
    <div className="page">
      <div className="crumbs">
        <Link href="/matters">Matters</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>{matter.title}</h1>
          {matter.incident && <div className="sub">{matter.incident}</div>}
        </div>
        <div className="row">
          <Link className="btn" href={`/matters/${matter.id}/demand`}>
            <Icon name="pen" />
            Demand Studio
          </Link>
          {isAdmin(ctx.role) && (
            <DeleteButton
              url={`/api/matters/${matter.id}`}
              confirmText={`Delete "${matter.title}" with all its records, chronology and demand? This can't be undone.`}
              redirectTo="/matters"
              label="Delete"
            />
          )}
        </div>
      </div>

      <div className="card">
        <div className="props">
          {props.map((p) => (
            <div className="prop" key={p.k}>
              <div className="k">
                <Icon name={p.icon} size={14} />
                {p.k}
              </div>
              <div className="v">{p.v}</div>
            </div>
          ))}
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <EditMatter
            matterId={matter.id}
            values={matter}
          />
        </div>
      </div>

      <div className="metrics">
        <div className="metric">
          <div className="n">{docs.length}</div>
          <div className="l">Documents · {pages} pages</div>
        </div>
        <div className="metric">
          <div className="n">{facts.length}</div>
          <div className="l">Facts found</div>
        </div>
        <div className="metric">
          <div className="n">{flagged}</div>
          <div className="l">Need review</div>
        </div>
        <div className="metric">
          <div className="n">${money(total)}</div>
          <div className="l">Medical specials</div>
        </div>
        <div className="metric">
          <div className="n">{gaps.length}</div>
          <div className="l">Gaps over {GAP_DAYS} days</div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 4 }}>Records</h2>
        <p className="muted small">
          Upload medical records, bills and the police report. Then build the chronology, and Whitlock will list every visit and
          bill with the page it came from, so you can check each one in a click.
        </p>
        <Uploader vaultId={matter.vault_id} />
        <div style={{ marginTop: 14 }}>
          <BuildChronology matterId={matter.id} unread={unread} total={facts.length} />
        </div>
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

      {tab === "chronology" &&
        (facts.length ? (
          <>
            {flagged > 0 && (
              <div className="alert warn">
                {flagged} {flagged === 1 ? "fact is" : "facts are"} flagged, usually because a date is missing or the quote didn&apos;t match
                the page exactly. It&apos;s worth a quick look before you draft.
              </div>
            )}
            <table className="grid">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Provider</th>
                  <th>What the record says</th>
                  <th>Source</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {facts.map((f) => (
                  <tr key={f.id} className={f.needs_review ? "flag" : ""}>
                    <td className="nowrap">{f.event_date ?? <span className="muted">No date</span>}</td>
                    <td>
                      <span className={`kind ${f.kind}`}>{f.kind}</span>
                    </td>
                    <td>{f.provider || <span className="muted">—</span>}</td>
                    <td>
                      {f.summary}
                      {f.amount !== null && !f.summary.includes(money(Number(f.amount))) && <strong> · ${money(Number(f.amount))}</strong>}
                      {f.quote && <div className="quote">“{f.quote}”</div>}
                      {f.note && <div className="small" style={{ color: "#6d5410", marginTop: 4 }}>{f.note}</div>}
                    </td>
                    <td className="nowrap small">
                      <a href={sourceHref(matter.vault_id, f)}>
                        <Icon name="link" size={13} /> p. {f.page_no ?? "?"}
                      </a>
                      <div className="muted" title={f.filename} style={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis" }}>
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
          </>
        ) : (
          <div className="empty">No facts yet. Upload records above, then choose Build chronology.</div>
        ))}

      {tab === "specials" &&
        (specials.length ? (
          <table className="grid">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Dates of service</th>
                <th className="num">Bills</th>
                <th className="num">Billed</th>
              </tr>
            </thead>
            <tbody>
              {specials.map((s) => (
                <tr key={s.provider}>
                  <td>{s.provider}</td>
                  <td className="nowrap">{s.first ? (s.first === s.last ? s.first : `${s.first} to ${s.last}`) : "—"}</td>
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
        ) : (
          <div className="empty">No bills found yet. Once you upload billing records and build the chronology, totals by provider show up here.</div>
        ))}

      {tab === "gaps" &&
        (gaps.length ? (
          <>
            <p className="muted small">
              Adjusters often point to long breaks in treatment to argue the injury had healed. It helps to explain each gap in the
              letter, for example a waitlist, travel, or a referral that took time.
            </p>
            <div className="list">
              {gaps.map((g) => (
                <div className="gap" key={g.from}>
                  <div className="days">{g.days}d</div>
                  <div>
                    <div style={{ fontWeight: 500 }}>
                      No visits from {g.from} to {g.to}
                    </div>
                    <div className="muted small">{g.days} days between appointments</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="empty">
            {facts.length ? `No gaps longer than ${GAP_DAYS} days. Nice and steady care so far.` : "Gaps in care show up here once the chronology is built."}
          </div>
        ))}

      {tab === "documents" &&
        (docs.length ? (
          <div className="list">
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
                  {d.error && <div className="small" style={{ color: d.status === "failed" ? "var(--danger)" : "#6d5410" }}>{d.error}</div>}
                </div>
                <span className={`badge ${d.scan_status === "done" ? "green" : d.scan_status === "error" ? "red" : ""}`}>
                  {d.scan_status === "done" ? "In chronology" : d.scan_status === "error" ? "Couldn't read" : d.status === "ready" ? "Not read yet" : d.status}
                </span>
                <DeleteButton url={`/api/documents/${d.id}`} confirmText={`Delete "${d.filename}" and its facts?`} />
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">No documents yet. Drop the client&apos;s records into the upload box above.</div>
        ))}
    </div>
  );
}
