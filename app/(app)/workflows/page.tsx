import Link from "next/link";
import { LayoutGrid, Layers, Play, Plus } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { PRACTICE_AREAS, type WorkflowStep } from "@/lib/templates";
import { figureFor } from "@/lib/workflow-figures";
import { ensureGallery } from "@/lib/workflows";
import { AreaIcon } from "@/components/AreaIcon";
import { ImportWorkflow } from "@/components/ImportWorkflow";
import { runNotWalledSql } from "@/lib/access";
import { formatDate } from "@/lib/client";
import { Meta, MetaItem } from "@/components/Meta";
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
          WHERE NOT w.draft AND w.archived_at IS NULL
          GROUP BY w.id ORDER BY w.name`,
      )
    ).rows,
  );
  // Runs stay when their workflow is deleted, and this is the way back to them.
  const pastRuns = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; name: string; input_label: string; created_at: Date }>(
        `SELECT r.id, w.name, r.input_label, r.created_at FROM workflow_runs r JOIN workflows w ON w.id = r.workflow_id
          WHERE w.archived_at IS NOT NULL AND r.created_by = $1 AND ${runNotWalledSql("r", "$1")} ORDER BY r.created_at DESC`,
        [ctx.user.id],
      )
    ).rows,
  );
  const area = (PRACTICE_AREAS as readonly string[]).includes(sp.area ?? "") ? sp.area : null;
  const workflows = area ? all.filter((w) => w.practice_area === area) : all;
  const count = (a: string) => all.filter((w) => w.practice_area === a).length;

  return (
    <div className="page">
      <div className="title-row list-head">
        <h1 className="title">Workflows</h1>
        <span className="spacer" />
        <ImportWorkflow />
        <Link href="/workflows/new" className="btn">
          <Plus size={16} /> New workflow
        </Link>
      </div>
      <nav className="area-chips" aria-label="Practice area">
        <Link href="/workflows" className={`area-chip ${area ? "" : "on"}`}>
          <LayoutGrid size={14} aria-hidden /> All <span className="n">{all.length}</span>
        </Link>
        {PRACTICE_AREAS.filter((a) => count(a) > 0).map((a) => (
          <Link key={a} href={`/workflows?area=${encodeURIComponent(a)}`} className={`area-chip ${area === a ? "on" : ""}`}>
            <AreaIcon area={a} /> {a} <span className="n">{count(a)}</span>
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
              <Meta className="tile-facts">
                {!area && (
                  <span className="meta-item">
                    <AreaIcon area={w.practice_area} /> {w.practice_area}
                  </span>
                )}
                <MetaItem icon={Layers} label="Steps">
                  {w.steps.length}
                </MetaItem>
                {w.runs > 0 && (
                  <MetaItem icon={Play} label="Runs">
                    {w.runs}
                  </MetaItem>
                )}
              </Meta>
              <div className="tile-desc">{w.description}</div>
            </div>
          </Link>
        ))}
      </div>
      {pastRuns.length > 0 && (
        <details className="card">
          <summary>Your runs of deleted workflows ({pastRuns.length})</summary>
          {pastRuns.map((r) => (
            <Link key={r.id} href={`/workflows/runs/${r.id}`} className="rp-file">
              <span style={{ minWidth: 0, flex: 1 }}>
                <span className="ellipsis run-name">
                  {r.name} · {r.input_label}
                </span>
                <span className="small muted">{formatDate(r.created_at)}</span>
              </span>
            </Link>
          ))}
        </details>
      )}
    </div>
  );
}
