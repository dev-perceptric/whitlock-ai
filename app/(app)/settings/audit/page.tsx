import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { formatDate } from "@/lib/client";
import { auditFilter, auditMatters, auditPeople, filterQuery, PAGE_LIMIT, searchAudit } from "@/lib/audit-search";
import { hasFeature } from "@/lib/billing";

export const metadata = { title: "Audit log · Whitlock" };

type Params = Record<string, string | string[] | undefined>;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Params> }) {
  const ctx = await requireOrgPage();
  if (!isAdmin(ctx.role)) notFound();
  const filter = auditFilter(await searchParams);
  const [events, people, matters, canExport] = await Promise.all([
    searchAudit(ctx.org.id, filter),
    auditPeople(ctx.org.id),
    auditMatters(ctx.org.id),
    hasFeature(ctx.org.id, "audit_export"),
  ]);
  const qs = filterQuery(filter);
  const filtered = qs !== "";

  return (
    <div className="page">
      <div className="topbar">
        <div className="crumb">
          <Link href="/settings">Settings</Link> <span>/</span> <span className="here">Audit log</span>
        </div>
        <span className="spacer" />
        {canExport ? (
          <a className="btn secondary" href={`/api/org/audit/export${qs ? `?${qs}` : ""}`} data-testid="audit-csv" download>
            Export CSV
          </a>
        ) : (
          <Link className="btn secondary" href="/settings#billing" title="Audit export is on the Team plan">
            Export CSV (Team plan)
          </Link>
        )}
      </div>
      <div className="title-row">
        <h1 className="title">Audit log</h1>
      </div>
      <p className="lede">
        Every action at {ctx.org.name} is kept for at least 7 years, also after the person leaves the firm.
      </p>

      <form className="audit-filter" method="get" data-testid="audit-filter">
        <label>
          Person
          <select name="user" defaultValue={filter.user}>
            <option value="">Everyone</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Action
          <input type="text" name="action" defaultValue={filter.action} placeholder="e.g. document." />
        </label>
        <label>
          Matter
          <select name="matter" defaultValue={filter.matter}>
            <option value="">All matters</option>
            {matters.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input type="date" name="from" defaultValue={filter.from} />
        </label>
        <label>
          To
          <input type="date" name="to" defaultValue={filter.to} />
        </label>
        <button className="btn" type="submit">
          Search
        </button>
        {filtered && (
          <Link className="btn ghost" href="/settings/audit">
            Clear
          </Link>
        )}
      </form>

      <p className="muted small" data-testid="audit-count">
        {events.length === PAGE_LIMIT ? `Showing the newest ${PAGE_LIMIT}. Narrow the search or export to see more.` : `${events.length} ${events.length === 1 ? "event" : "events"}`}
      </p>
      <table className="dtable" data-testid="audit-table">
        <thead>
          <tr>
            <th>When</th>
            <th>Who</th>
            <th>Action</th>
            <th>Target</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td className="dim">{formatDate(e.created_at)}</td>
              <td>{e.actor || "—"}</td>
              <td>
                <code>{e.action}</code>
              </td>
              <td className="dim audit-target">{e.target}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
