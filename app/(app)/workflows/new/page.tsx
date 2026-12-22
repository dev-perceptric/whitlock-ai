import { requireOrgPage } from "@/lib/auth";
import { firmAiMode } from "@/lib/firm-ai";
import { sampleFiles } from "@/lib/workflows";
import { Crumbs } from "@/components/Crumbs";
import { WorkflowBuilder } from "@/components/WorkflowBuilder";

export const metadata = { title: "New workflow · Whitlock" };

export default async function NewWorkflowPage() {
  const ctx = await requireOrgPage();
  const samples = await sampleFiles(ctx.org.id, ctx.user.id);
  return (
    <div className="page narrow">
      <div className="topbar">
        <Crumbs path={[{ href: "/workflows", label: "Workflows" }]} />
      </div>
      <div className="title-row">
        <h1 className="title">New workflow</h1>
      </div>
      <p className="lede">Describe the task and Whitlock builds the steps, or build them yourself below.</p>
      <WorkflowBuilder samples={samples} demo={(await firmAiMode(ctx.org.id)) === "demo"} />
    </div>
  );
}
