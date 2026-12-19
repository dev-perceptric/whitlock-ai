import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { WorkflowEditor } from "@/components/WorkflowEditor";

export const metadata = { title: "New workflow · Whitlock" };

export default async function NewWorkflowPage() {
  await requireOrgPage();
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
      <p className="lede">Each step sends a prompt to Whitlock. Steps run in order.</p>
      <WorkflowEditor />
    </div>
  );
}
