import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { getWorkflow } from "@/lib/workflows";
import { RunWorkflow } from "@/components/RunWorkflow";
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
        WHERE d.status = 'ready' ORDER BY v.name, d.filename LIMIT 500`,
    );
    const runs = await db.query<{ id: string; status: string; input_label: string; created_at: Date }>(
      "SELECT id, status, input_label, created_at FROM workflow_runs WHERE workflow_id = $1 ORDER BY created_at DESC LIMIT 20",
      [id],
    );
    return { docs: docs.rows, runs: runs.rows };
  });

  return (
    <div className="page">
      <div className="crumbs">
        <Link href="/workflows">Workflows</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>{wf.name}</h1>
          {wf.description && <div className="sub">{wf.description}</div>}
        </div>
        <div className="row">
          <Link href={`/workflows/${wf.id}/edit`} className="btn secondary">
            Edit
          </Link>
          <DeleteButton url={`/api/workflows/${wf.id}`} confirmText={`Delete the "${wf.name}" workflow?`} redirectTo="/workflows" />
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Run</h2>
        <RunWorkflow workflowId={wf.id} docs={docs} />
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Steps</h2>
        <div className="stack">
          {wf.steps.map((s, i) => (
            <div key={i} className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
              <span className="step-num">{i + 1}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>{s.title}</div>
                <div className="muted small" style={{ whiteSpace: "pre-wrap" }}>
                  {s.prompt.length > 300 ? s.prompt.slice(0, 300) + "..." : s.prompt}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Recent runs</h2>
        {runs.length === 0 ? (
          <div className="muted">No runs yet.</div>
        ) : (
          <div className="list">
            {runs.map((r) => (
              <div className="list-item" key={r.id}>
                <Link href={`/workflows/runs/${r.id}`} className="title" style={{ flex: 1 }}>
                  {r.input_label}
                </Link>
                <span className={`badge ${r.status === "done" ? "green" : r.status === "failed" ? "red" : "amber"}`}>{r.status}</span>
                <span className="muted small">{formatDate(r.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
