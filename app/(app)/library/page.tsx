import Link from "next/link";
import { Workflow } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import type { WorkflowStep } from "@/lib/templates";
import { canChange, ensureLibrary, listColumnSets, listPrompts } from "@/lib/library";
import { formatDate } from "@/lib/client";
import { ColumnSetCards, PromptCards } from "@/components/LibraryItems";

const BUILT_IN = "Whitlock";

export const metadata = { title: "Library · Whitlock" };


export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab === "columns" || sp.tab === "prompts" ? sp.tab : "workflows";
  const ctx = await requireOrgPage();
  await ensureLibrary(ctx.org.id);
  const { workflows, prompts, sets } = await withOrg(ctx.org.id, async (db) => ({
    workflows: (await db.query<{ id: string; name: string; description: string; steps: WorkflowStep[] }>("SELECT id, name, description, steps FROM workflows WHERE NOT draft ORDER BY name")).rows,
    prompts: await listPrompts(db),
    sets: await listColumnSets(db),
  }));
  const meta = (x: { id: string; created_by: string | null; author: string | null; updated_at: Date }) => ({
    id: x.id,
    author: x.created_by ? (x.author ?? "Former member") : BUILT_IN,
    updated: formatDate(x.updated_at),
    canChange: canChange(ctx, x.created_by),
  });

  return (
    <div className="page">
      <div className="topbar" />
      <div className="title-row">
        <h1 className="title">Library</h1>
      </div>
      <p className="lede">Reusable workflows, column sets and prompts for your firm.</p>
      <div className="tabs">
        <Link href="/library" className={tab === "workflows" ? "on" : ""}>
          Workflows
        </Link>
        <Link href="/library?tab=columns" className={tab === "columns" ? "on" : ""}>
          Column sets
        </Link>
        <Link href="/library?tab=prompts" className={tab === "prompts" ? "on" : ""}>
          Prompts
        </Link>
      </div>

      {tab === "workflows" && (
        <div className="cards">
          {workflows.map((w) => (
            <Link key={w.id} href={`/workflows/${w.id}`} className="tile">
              <div className="tile-thumb">
                <Workflow size={28} strokeWidth={1.3} />
              </div>
              <div className="tile-body">
                <div className="tile-title">{w.name}</div>
                <div className="tile-meta">
                  {w.steps.length} {w.steps.length === 1 ? "step" : "steps"}
                </div>
                <div className="tile-desc">{w.description}</div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {tab === "columns" && <ColumnSetCards sets={sets.map((x) => ({ ...meta(x), name: x.name, description: x.description, columns: x.columns.map((c) => c.label) }))} />}

      {tab === "prompts" && <PromptCards prompts={prompts.map((x) => ({ ...meta(x), title: x.title, prompt: x.prompt }))} />}
    </div>
  );
}
