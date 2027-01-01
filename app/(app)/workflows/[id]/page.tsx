import { runNotWalledSql, visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, FileText, History, Layers, MoreHorizontal, Pencil, Play } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { getWorkflow, inputsOf, isStalled, mayEditWorkflow } from "@/lib/workflows";
import { RunStatus } from "@/components/RunActions";
import { RunWorkflow } from "@/components/RunWorkflow";
import { WorkflowCanvas } from "@/components/WorkflowCanvas";
import { DeleteButton } from "@/components/forms";
import { AreaIcon } from "@/components/AreaIcon";
import { Crumbs } from "@/components/Crumbs";
import { Meta, MetaItem } from "@/components/Meta";
import { ToolMenu } from "@/components/ToolMenu";

export default async function WorkflowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const wf = await getWorkflow(ctx.org.id, id);
  if (!wf) notFound();
  const { docs, vaults, runs, others } = await withOrg(ctx.org.id, async (db) => {
    const docs = await db.query<{ id: string; filename: string; vault_name: string; pages: number }>(
      `SELECT d.id, d.filename, v.name AS vault_name, d.page_count AS pages
         FROM documents d JOIN vaults v ON v.id = d.vault_id
        WHERE d.status = 'ready' AND ${visibleVaultSql("v", "$1")} ORDER BY v.name, d.filename LIMIT 500`,
      [ctx.user.id],
    );
    const vaults = await db.query<{ id: string; name: string; files: number; pages: number }>(
      `SELECT v.id, v.name, count(d.id)::int AS files, COALESCE(sum(d.page_count), 0)::int AS pages
         FROM vaults v LEFT JOIN documents d ON d.vault_id = v.id AND d.status = 'ready'
        WHERE ${visibleVaultSql("v", "$1")} GROUP BY v.id ORDER BY v.name`,
      [ctx.user.id],
    );
    const runs = await db.query<{ id: string; status: string; input_label: string; created_at: Date; updated_at: Date }>(
      `SELECT id, status, input_label, created_at, updated_at FROM workflow_runs r WHERE workflow_id = $1 AND created_by = $2 AND ${runNotWalledSql("r", "$2")} ORDER BY created_at DESC LIMIT 20`,
      [id, ctx.user.id],
    );
    const others = await db.query("SELECT 1 FROM workflow_runs WHERE workflow_id = $1 AND created_by IS DISTINCT FROM $2 LIMIT 1", [id, ctx.user.id]);
    return { docs: docs.rows, vaults: vaults.rows, runs: runs.rows, others: others.rows.length > 0 };
  });

  const now = Date.now();
  const canEdit = mayEditWorkflow(wf, ctx.user.id, ctx.role);
  const runsNote = others ? " Past runs are kept for the people who made them." : runs.length > 0 ? " Your past runs of it are deleted too." : "";

  return (
    <div className="page">
      <div className="topbar">
        <Crumbs path={[{ href: "/workflows", label: "Workflows" }]} />
        <span className="spacer" />
        {canEdit && (
          <Link href={`/workflows/${wf.id}/edit`} className="btn secondary">
            <Pencil size={14} /> Edit
          </Link>
        )}
        <ToolMenu iconOnly label="More" icon={<MoreHorizontal size={18} />} testId="wf-more">
          <a className="btn secondary" href={`/api/workflows/${wf.id}/export`} download title="Save this workflow as a file you can share">
            <Download size={14} /> Export
          </a>
          {canEdit && <DeleteButton url={`/api/workflows/${wf.id}`} confirmText={`Delete the "${wf.name}" workflow?${runsNote}`} redirectTo="/workflows" />}
        </ToolMenu>
      </div>
      <div className="title-row">
        <h1 className="title">{wf.name}</h1>
      </div>
      {wf.description && <p className="lede">{wf.description}</p>}
      <Meta className="page-meta">
        <span className="meta-item">
          <AreaIcon area={wf.practice_area} /> {wf.practice_area}
        </span>
        <MetaItem icon={Layers} label="Steps">
          {wf.steps.length} {wf.steps.length === 1 ? "step" : "steps"}
        </MetaItem>
      </Meta>

      <div className="run-grid">
        <WorkflowCanvas steps={wf.steps} inputs={inputsOf(wf)} />
        <div>
          <div className="card">
            <h2>
              <Play size={16} /> Run
            </h2>
            <RunWorkflow workflowId={wf.id} steps={wf.steps.map((x) => x.title)} inputs={inputsOf(wf)} docs={docs} vaults={vaults} />
          </div>
          {runs.length > 0 && (
            <div className="card">
              <h2>
                <History size={16} /> Your recent runs
              </h2>
              {runs.map((r) => (
                <Link key={r.id} href={`/workflows/runs/${r.id}`} className="rp-file" style={{ alignItems: "center" }}>
                  <FileText size={15} className="muted" />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span className="ellipsis run-name">{r.input_label}</span>
                    <span className="small muted">{formatDate(r.created_at)}</span>
                  </span>
                  <RunStatus status={isStalled(r, now) ? "stalled" : r.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
