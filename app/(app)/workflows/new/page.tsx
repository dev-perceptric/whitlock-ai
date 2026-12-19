import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { firmAiMode } from "@/lib/firm-ai";
import { sampleFiles } from "@/lib/workflows";
import { WorkflowBuilder } from "@/components/WorkflowBuilder";

export const metadata = { title: "New workflow · Whitlock" };

export default async function NewWorkflowPage() {
  const ctx = await requireOrgPage();
  const samples = await sampleFiles(ctx.org.id, ctx.user.id);
  return (
    <div className="page narrow">
      <div className="topbar">
        <div className="crumb">
          <Link href="/workflows">Workflows</Link> <span>/</span> <span className="here">New</span>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">New workflow</h1>
      </div>
      <p className="lede">Describe the task and Whitlock builds the steps, or build them yourself. Steps run in order.</p>
      <WorkflowBuilder samples={samples} demo={(await firmAiMode(ctx.org.id)) === "demo"} />
    </div>
  );
}
