import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { otherMembers } from "@/lib/playbook-pages";
import { sampleFiles } from "@/lib/workflows";
import { PlaybookEditor } from "@/components/Playbooks";

export const metadata = { title: "New playbook · Whitlock" };

export default async function NewPlaybookPage() {
  const ctx = await requireOrgPage();
  const [people, files] = await Promise.all([withOrg(ctx.org.id, (db) => otherMembers(db, ctx.org.id, ctx.user.id)), sampleFiles(ctx.org.id, ctx.user.id)]);
  return (
    <div className="page">
      <div className="topbar">
        <div className="crumb">
          <Link href="/library?tab=playbooks" className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href="/library?tab=playbooks">Playbooks</Link>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">New playbook</h1>
      </div>
      <p className="lede">Write your firm&apos;s position on each clause, or draft the rules from contracts you signed.</p>
      <PlaybookEditor id={null} initial={{ name: "", contractType: "", description: "", rules: [], editors: [] }} files={files} people={people} canDelete={false} />
    </div>
  );
}
