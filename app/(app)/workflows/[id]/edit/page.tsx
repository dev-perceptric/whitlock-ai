import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { getWorkflow } from "@/lib/workflows";
import { WorkflowEditor } from "@/components/WorkflowEditor";

export default async function EditWorkflowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const wf = await getWorkflow(ctx.org.id, id);
  if (!wf) notFound();
  return (
    <div className="page">
      <div className="crumbs">
        <Link href="/workflows">Workflows</Link> / <Link href={`/workflows/${wf.id}`}>{wf.name}</Link> /
      </div>
      <div className="page-head">
        <h1>Edit workflow</h1>
      </div>
      <WorkflowEditor id={wf.id} initial={{ name: wf.name, description: wf.description, steps: wf.steps }} />
    </div>
  );
}
