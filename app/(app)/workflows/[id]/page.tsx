import { visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Pencil } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { getWorkflow } from "@/lib/workflows";
import { RunWorkflow } from "@/components/RunWorkflow";
import { WorkflowCanvas } from "@/components/WorkflowCanvas";
import { DeleteButton } from "@/components/forms";

export default async function WorkflowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const wf = await getWorkflow(ctx.org.id, id);
  if (!wf) notFound();
  const { docs, runs } = await withOrg(ctx.org.id, async (db) => {
    const docs = await db.query<{ id: string; filename: string; vault_name: string }>(
      `SELECT d.id, d.filename, v.name AS vault_name
         FROM documents d JOIN vaults v ON v.id = d.vault_id
        WHERE d.status = 'ready' AND ${visibleVaultSql("v", "$1")} ORDER BY v.name, d.filename LIMIT 500`,
      [ctx.user.id],
    );
    const runs = await db.query<{ id: string; status: string; input_label: string; created_at: Date }>(
      "SELECT id, status, input_label, created_at FROM workflow_runs WHERE workflow_id = $1 ORDER BY created_at DESC LIMIT 20",
      [id],
    );
    return { docs: docs.rows, runs: runs.rows };
  });

  return (
    <div className="page">
      <div className="topbar">
        <div className="crumb">
          <Link href="/workflows" className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href="/workflows">Workflows</Link>
          <ChevronRight size={14} />
          <span className="here">{wf.name}</span>
        </div>
        <span className="spacer" />
        <Link href={`/workflows/${wf.id}/edit`} className="btn secondary">
          <Pencil size={14} /> Edit
        </Link>
        <DeleteButton url={`/api/workflows/${wf.id}`} confirmText={`Delete the "${wf.name}" workflow?`} redirectTo="/workflows" />
      </div>
      <div className="title-row">
        <h1 className="title">{wf.name}</h1>
        <span className="title-meta">
          {wf.steps.length} {wf.steps.length === 1 ? "step" : "steps"}
        </span>
      </div>
      {wf.description && <p className="lede">{wf.description}</p>}

      <div className="run-grid">
        <WorkflowCanvas steps={wf.steps} />
        <div>
          <div className="card">
            <h2>Run</h2>
            <RunWorkflow workflowId={wf.id} docs={docs} />
          </div>
          <div className="card">
            <h2>Recent runs</h2>
            {runs.length === 0 ? (
              <div className="muted small">No runs yet.</div>
            ) : (
              runs.map((r) => (
                <Link key={r.id} href={`/workflows/runs/${r.id}`} className="rp-file" style={{ alignItems: "center" }}>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <div className="ellipsis">{r.input_label}</div>
                    <div className="meta">{formatDate(r.created_at)}</div>
                  </span>
                  <span className={`pill ${r.status === "done" ? "green" : r.status === "failed" ? "red" : "amber"}`}>{r.status}</span>
                </Link>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
