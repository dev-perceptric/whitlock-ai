import Link from "next/link";
import { Archive, Briefcase, Users, X } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { listMatters } from "@/lib/matters";
import { EmptyState } from "@/components/EmptyState";
import { NewMatter } from "@/components/Matters";
import { Meta, MetaItem } from "@/components/Meta";
import { SearchBox } from "@/components/SearchBox";
import { Select } from "@/components/Select";

export const metadata = { title: "Matters · Whitlock" };

const DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };

export default async function MattersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const ctx = await requireOrgPage();
  const { q = "", status = "" } = await searchParams;
  const filter = status === "open" || status === "closed" ? status : "";
  const matters = await withOrg(ctx.org.id, (db) => listMatters(db, ctx.user.id, q, filter));
  const bare = !matters.length && !q && !filter;

  return (
    <div className="page">
      <div className="title-row list-head">
        <h1 className="title">Matters</h1>
        <span className="spacer" />
        {!bare && <NewMatter />}
      </div>

      {!bare && (
        <form className="row matter-search" key={`${q}|${filter}`}>
          <SearchBox value={q} placeholder="Search by name, number or client" label="Search matters" />
          <Select submits name="status" defaultValue={filter} aria-label="Status" options={[{ value: "", label: "Open and closed" }, { value: "open", label: "Open" }, { value: "closed", label: "Closed" }]} />
          {(q || filter) && (
            <Link className="btn ghost" href="/matters">
              <X size={14} /> Clear
            </Link>
          )}
        </form>
      )}

      {matters.length === 0 ? (
        <EmptyState figure="matter" title={bare ? "No matters yet" : "No matters match"} action={bare && <NewMatter />}>
          {bare && "One for each client case or deal. Its Vaults, threads, team and dates stay together."}
        </EmptyState>
      ) : (
        <table className="dtable stack-rows" data-testid="matters">
          <thead>
            <tr>
              <th>Matter</th>
              <th>Client</th>
              <th>Inside</th>
              <th>Status</th>
              <th>Opened</th>
            </tr>
          </thead>
          <tbody>
            {matters.map((m) => (
              <tr key={m.id}>
                <td>
                  <Link href={`/matters/${m.id}`} className="name">
                    <Briefcase size={16} style={{ color: "var(--muted)" }} />
                    <span>{m.name}</span>
                    {m.number && <span className="dim small">{m.number}</span>}
                  </Link>
                </td>
                <td>{m.client}</td>
                <td>
                  <Meta className="tight">
                    <MetaItem icon={Archive} label="Vaults">
                      {m.vaults}
                    </MetaItem>
                    <MetaItem icon={Users} label="People on the team">
                      {m.team}
                    </MetaItem>
                  </Meta>
                </td>
                <td>
                  <span className={`pill ${m.status === "open" ? "green" : ""}`}>{m.status === "open" ? "Open" : "Closed"}</span>
                </td>
                <td className="dim">{m.opened_at.toLocaleDateString("en-US", DATE)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
