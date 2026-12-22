import Link from "next/link";
import { notFound } from "next/navigation";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { money } from "@/lib/ai-price";
import { usageReport, type UseLine } from "@/lib/usage-report";
import { MonthPicker } from "@/components/MonthPicker";
import { Crumbs } from "@/components/Crumbs";
import { CircleDollarSign, Download, Gavel, MessageSquare, Shapes, Type, UsersRound, type LucideIcon } from "lucide-react";

export const metadata = { title: "AI use · Whitlock" };

const num = (n: number) => n.toLocaleString("en-US");
const FULL = 100;

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const ctx = await requireOrgPage();
  if (!isAdmin(ctx.role)) notFound();
  const r = await usageReport(ctx.org.id, ctx.user.id, (await searchParams).month);
  return (
    <div className="page">
      <div className="topbar">
        <Crumbs path={[{ href: "/settings", label: "Settings" }]} />
        <span className="spacer" />
        {r.kinds.length > 0 && (
          <a className="btn secondary" href={`/api/org/usage/export?month=${r.month}`} download data-testid="usage-csv">
            <Download size={15} /> Export CSV
          </a>
        )}
      </div>
      <div className="title-row">
        <h1 className="title">AI use</h1>
        <span className="spacer" />
        <MonthPicker month={r.month} months={r.months} />
      </div>
      <p className="lede">See which matters use the AI most, so you can plan costs or pass them on.</p>

      <div className="stat-row three">
        <Stat value={r.total.cost === null ? "Not set" : money(r.total.cost)} label="Estimated cost" icon={CircleDollarSign} />
        <Stat value={num(r.total.tokens)} label="AI tokens" icon={Type} />
        <Stat value={num(r.total.calls)} label="Requests" icon={MessageSquare} />
      </div>
      <p className="muted small" data-testid="usage-note">
        {r.total.cost === null
          ? "This server uses a different AI model, and its price isn't set yet. Whoever runs the server can add it with AI_PRICE_INPUT and AI_PRICE_OUTPUT."
          : "The cost is an estimate at the AI provider's list price. Your bill may differ. A token is a short piece of text, about three quarters of a word."}
      </p>
      {r.earlier > 0 && (
        <div className="alert info" data-testid="usage-earlier">
          {num(r.earlier)} of these tokens can&apos;t be split up, because they were used before Whitlock kept these details.
        </div>
      )}

      <UseTable icon={Gavel} title="By matter" first="Matter" rows={r.matters} total={r.total.tokens} testid="use-matters" href={(m) => (m.id ? `/matters/${m.id}` : "")} />
      <div className="grid-2">
        <UseTable icon={UsersRound} title="By person" first="Person" rows={r.people} uploads tokens={false} total={r.total.tokens} testid="use-people" />
        <UseTable icon={Shapes} title="By kind of work" first="Work" rows={r.kinds} tokens={false} total={r.total.tokens} testid="use-kinds" />
      </div>
    </div>
  );
}

function Stat({ value, label, icon: Icon }: { value: string; label: string; icon: LucideIcon }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">
        <Icon size={14} aria-hidden /> {label}
      </div>
    </div>
  );
}

function UseTable({ icon: Icon, title, first, rows, uploads = false, tokens = true, total, testid, href }: { icon: LucideIcon; title: string; first: string; rows: (UseLine & { uploads?: number })[]; /** Also show how many files each person added. */ uploads?: boolean; /** Show the token count. The bar shows the share either way. */ tokens?: boolean; total: number; testid: string; href?: (r: UseLine) => string }) {
  return (
    <div className="card" data-testid={testid}>
      <h2>
        <Icon size={17} aria-hidden /> {title}
      </h2>
      {rows.length === 0 ? (
        <p className="muted">No AI use to show for this month.</p>
      ) : (
        <table className="dtable use-table">
          <thead>
            <tr>
              <th>{first}</th>
              <th className="num">Requests</th>
              {tokens && <th className="num">Tokens</th>}
              <th className="num">Est. cost</th>
              {uploads && <th className="num">Uploads</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const link = href?.(r);
              return (
                <tr key={r.id || `none-${i}`}>
                  <td>
                    {link ? <Link href={link}>{r.name}</Link> : r.name}
                    {r.note && <div className="muted small">{r.note}</div>}
                    <div className="meter use-bar" aria-hidden="true">
                      <span style={{ width: `${total ? (r.tokens / total) * FULL : 0}%` }} />
                    </div>
                  </td>
                  <td className="num">{num(r.calls)}</td>
                  {tokens && <td className="num">{num(r.tokens)}</td>}
                  <td className="num">{r.cost === null ? "" : money(r.cost)}</td>
                  {uploads && <td className="num">{num(r.uploads ?? 0)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
