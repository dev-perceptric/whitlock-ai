import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { plainAction } from "@/lib/activity";
import { auditActions, auditFilter, auditHides, auditMatters, auditPeople, filterQuery, HIDDEN_NOTE, PAGE_LIMIT, searchAudit } from "@/lib/audit-search";
import { hasFeature } from "@/lib/billing";
import { Select } from "@/components/Select";
import { DateField } from "@/components/DateField";
import { ActivityTable } from "@/components/ActivityTable";
import { Crumbs } from "@/components/Crumbs";
import { Download, ShieldCheck, X } from "lucide-react";

export const metadata = { title: "Audit log · Whitlock" };

/** One choice per action, and one for all of a kind ("document.") when the firm has more than one of them. */
function actionChoices(actions: string[], picked: string): { value: string; label: string }[] {
  const kinds = new Map<string, string[]>();
  for (const a of actions) kinds.set(a.split(".")[0], [...(kinds.get(a.split(".")[0]) ?? []), a]);
  const list = Array.from(kinds).flatMap(([kind, all]) => [
    ...(all.length > 1 ? [{ value: `${kind}.`, label: `${plainAction(kind)}: anything` }] : []),
    ...all.map((a) => ({ value: a, label: plainAction(a) })),
  ]);
  // A link can carry a start of an action that isn't in the list.
  const known = !picked || list.some((o) => o.value === picked);
  return [{ value: "", label: "Any action" }, ...(known ? [] : [{ value: picked, label: plainAction(picked) }]), ...list];
}

type Params = Record<string, string | string[] | undefined>;

export default async function AuditPage({ searchParams }: { searchParams: Promise<Params> }) {
  const ctx = await requireOrgPage();
  if (!isAdmin(ctx.role)) notFound();
  const filter = auditFilter(await searchParams);
  const [events, people, matters, actions, canExport, hides] = await Promise.all([
    searchAudit(ctx.org.id, ctx.user.id, filter),
    auditPeople(ctx.org.id),
    auditMatters(ctx.org.id, ctx.user.id),
    auditActions(ctx.org.id),
    hasFeature(ctx.org.id, "audit_export"),
    auditHides(ctx.org.id, ctx.user.id),
  ]);
  const qs = filterQuery(filter);
  const filtered = qs !== "";

  return (
    <div className="page">
      <div className="topbar wrap">
        <Crumbs path={[{ href: "/settings", label: "Settings" }]} />
        <span className="spacer" />
        {canExport ? (
          <a className="btn secondary" href={`/api/org/audit/export${qs ? `?${qs}` : ""}`} data-testid="audit-csv" download>
            <Download size={15} /> Export CSV
          </a>
        ) : (
          <Link className="btn secondary" href="/settings#billing" title="Audit export is on the Team plan">
            <Download size={15} /> Export CSV (Team plan)
          </Link>
        )}
      </div>
      <div className="title-row">
        <h1 className="title">Audit log</h1>
      </div>
      <div className="meta page-meta">
        <span className="meta-item">
          <ShieldCheck size={14} aria-hidden /> Kept for at least 7 years, also after someone leaves the firm
        </span>
      </div>

      <form className="audit-filter" method="get" data-testid="audit-filter" key={qs}>
        <Select submits name="user" aria-label="Person" defaultValue={filter.user} options={[{ value: "", label: "Everyone" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
        <Select submits name="action" aria-label="Action" defaultValue={filter.action} options={actionChoices(actions, filter.action)} />
        <Select submits name="matter" aria-label="Matter" defaultValue={filter.matter} options={[{ value: "", label: "All matters" }, ...matters.map((m) => ({ value: m.id, label: m.name }))]} />
        <span className="date-range">
          <DateField submits name="from" aria-label="From" placeholder="From" defaultValue={filter.from} />
          <span className="muted">to</span>
          <DateField submits name="to" aria-label="To" placeholder="To" defaultValue={filter.to} />
        </span>
        {filtered && (
          <Link className="btn ghost" href="/settings/audit">
            <X size={14} /> Clear
          </Link>
        )}
      </form>

      <p className="muted small" data-testid="audit-count">
        {events.length === PAGE_LIMIT ? `The newest ${PAGE_LIMIT} are shown. Narrow the search or export to see more.` : `${events.length} ${events.length === 1 ? "event" : "events"}.`} Times are in UTC.
      </p>
      {hides && (
        <p className="muted small" data-testid="audit-hidden">
          {HIDDEN_NOTE}
        </p>
      )}
      <ActivityTable events={events} who testId="audit-table" />
    </div>
  );
}
