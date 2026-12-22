import Link from "next/link";
import { Briefcase } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { listMatters } from "@/lib/matters";
import { EmptyState } from "@/components/EmptyState";
import { NewMatter } from "@/components/Matters";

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
      <div className="topbar">
        <span className="spacer" />
        {!bare && <NewMatter />}
      </div>
      <div className="title-row">
        <h1 className="title">Matters</h1>
      </div>
      <p className="lede">Each client case or deal. File Vaults, threads and workflow runs under a matter, set its team, and wall off people with a conflict.</p>

      {!bare && (
        <form className="row matter-search">
          <input name="q" defaultValue={q} placeholder="Search by name, number or client" aria-label="Search matters" className="grow" />
          <select name="status" defaultValue={filter} aria-label="Status">
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>
          <button className="btn secondary" type="submit">
            Search
          </button>
        </form>
      )}

      {matters.length === 0 ? (
        <EmptyState figure="matter" title={bare ? "No matters yet" : "No matters match"} action={bare && <NewMatter />}>
          {bare && "Open a matter for each client case or deal."}
        </EmptyState>
      ) : (
        <table className="dtable" data-testid="matters">
          <thead>
            <tr>
              <th>Matter</th>
              <th>Number</th>
              <th>Client</th>
              <th className="num">Vaults</th>
              <th className="num">Team</th>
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
                  </Link>
                </td>
                <td className="dim">{m.number || "—"}</td>
                <td>{m.client || "—"}</td>
                <td className="num">{m.vaults}</td>
                <td className="num">{m.team}</td>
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
