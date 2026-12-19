import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { WorkflowEditor } from "@/components/WorkflowEditor";

export const metadata = { title: "New workflow · Whitlock" };

export default async function NewWorkflowPage() {
  await requireOrgPage();
  return (
    <div className="page">
      <div className="crumbs">
        <Link href="/workflows">Workflows</Link> /
      </div>
      <div className="page-head">
        <h1>New workflow</h1>
      </div>
      <WorkflowEditor />
    </div>
  );
}
