import { notFound, redirect } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { getWorkflow, mayEditWorkflow, sampleFiles } from "@/lib/workflows";
import { Crumbs } from "@/components/Crumbs";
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
        <Crumbs
          path={[
            { href: "/workflows", label: "Workflows" },
            { href: `/workflows/${wf.id}`, label: wf.name },
          ]}
        />
      </div>
      <div className="title-row">
        <h1 className="title">Edit workflow</h1>
      </div>
      <WorkflowEditor id={wf.id} initial={{ name: wf.name, description: wf.description, steps: wf.steps, practiceArea: wf.practice_area, inputs: wf.inputs }} samples={samples} />
    </div>
  );
}
