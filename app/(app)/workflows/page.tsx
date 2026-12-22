import Link from "next/link";
import { Plus } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { PRACTICE_AREAS, type WorkflowStep } from "@/lib/templates";
import { figureFor } from "@/lib/workflow-figures";
import { ensureGallery } from "@/lib/workflows";
import { ImportWorkflow } from "@/components/ImportWorkflow";
import { Drawing } from "@/components/Drawing";

export const metadata = { title: "Workflows · Whitlock" };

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
        <ImportWorkflow />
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
      <div className="cards drawn four">
        {workflows.map((w) => (
          <Link key={w.id} href={`/workflows/${w.id}`} className="tile">
            <div className="tile-thumb">
              <Drawing figure={figureFor(w.name)} />
            </div>
            <div className="tile-body">
              <div className="tile-title">{w.name}</div>
              <div className="tile-meta">
                {w.practice_area} · {w.steps.length} {w.steps.length === 1 ? "step" : "steps"} · {w.runs}{" "}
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
