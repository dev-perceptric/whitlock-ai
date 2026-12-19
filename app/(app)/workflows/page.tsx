import Link from "next/link";
import { Plus, Workflow } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { PRACTICE_AREAS, type WorkflowStep } from "@/lib/templates";
import { ensureGallery } from "@/lib/workflows";

export const metadata = { title: "Workflows · Whitlock" };

const STEP_DOTS = ["#2b5fd9", "#7c4dda", "#d4761c"];

export default async function WorkflowsPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireOrgPage();
  await ensureGallery(ctx.org.id);
  const all = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; name: string; description: string; steps: WorkflowStep[]; practice_area: string; runs: number }>(
        `SELECT w.id, w.name, w.description, w.steps, w.practice_area, count(r.id)::int AS runs
           FROM workflows w LEFT JOIN workflow_runs r ON r.workflow_id = w.id
          WHERE NOT w.draft
          GROUP BY w.id ORDER BY w.name`,
      )
    ).rows,
  );
  const area = (PRACTICE_AREAS as readonly string[]).includes(sp.area ?? "") ? sp.area : null;
  const workflows = area ? all.filter((w) => w.practice_area === area) : all;
  const count = (a: string) => all.filter((w) => w.practice_area === a).length;

  return (
    <div className="page">
      <div className="topbar">
        <span className="spacer" />
        <Link href="/workflows/new" className="btn">
          <Plus size={16} /> New workflow
        </Link>
      </div>
      <div className="title-row">
        <h1 className="title">Workflows</h1>
      </div>
      <p className="lede">Step-by-step legal tasks your firm runs again and again. Shared by everyone at your firm.</p>
      <nav className="area-chips" aria-label="Practice area">
        <Link href="/workflows" className={`area-chip ${area ? "" : "on"}`}>
          All<span className="n">{all.length}</span>
        </Link>
        {PRACTICE_AREAS.filter((a) => count(a) > 0).map((a) => (
          <Link key={a} href={`/workflows?area=${encodeURIComponent(a)}`} className={`area-chip ${area === a ? "on" : ""}`}>
            {a}
            <span className="n">{count(a)}</span>
          </Link>
        ))}
      </nav>
      <div className="cards">
        <Link href="/workflows/new" className="tile new">
          <Plus size={20} />
          New workflow
        </Link>
        {workflows.map((w) => (
          <Link key={w.id} href={`/workflows/${w.id}`} className="tile">
            <div className="tile-thumb" style={{ flexDirection: "column", gap: 6 }}>
              {w.steps.slice(0, 3).map((s, i) => (
                <span key={i} className="pill" style={{ background: "#fff", maxWidth: "80%", overflow: "hidden" }}>
                  <span className="dot" style={{ background: STEP_DOTS[i] }} />
                  <span className="ellipsis">{s.title}</span>
                </span>
              ))}
            </div>
            <div className="tile-body">
              <div className="tile-title">{w.name}</div>
              <div className="tile-meta">
                <Workflow size={12} style={{ verticalAlign: -2 }} /> {w.practice_area} · {w.steps.length} {w.steps.length === 1 ? "step" : "steps"} · {w.runs}{" "}
                {w.runs === 1 ? "run" : "runs"}
              </div>
              <div className="tile-desc">{w.description}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
