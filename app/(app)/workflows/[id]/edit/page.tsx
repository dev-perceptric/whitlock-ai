import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { getWorkflow, mayEditWorkflow, sampleFiles } from "@/lib/workflows";
import { WorkflowEditor } from "@/components/WorkflowEditor";

export default async function EditWorkflowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const wf = await getWorkflow(ctx.org.id, id);
  if (!wf) notFound();
  if (!mayEditWorkflow(wf, ctx.user.id, ctx.role)) redirect(`/workflows/${wf.id}`);
  const samples = await sampleFiles(ctx.org.id, ctx.user.id);
  return (
    <div className="page narrow">
      <div className="topbar">
        <div className="crumb">
          <Link href="/workflows">Workflows</Link> <span>/</span> <Link href={`/workflows/${wf.id}`}>{wf.name}</Link> <span>/</span>{" "}
          <span className="here">Edit</span>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">Edit workflow</h1>
      </div>
      <p className="lede">Each step sends a prompt to Whitlock. Steps run in order.</p>
      <WorkflowEditor id={wf.id} initial={{ name: wf.name, description: wf.description, steps: wf.steps, practiceArea: wf.practice_area, inputs: wf.inputs }} samples={samples} />
    </div>
  );
}
