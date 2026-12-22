import Link from "next/link";
import { Plus } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import type { WorkflowStep } from "@/lib/templates";
import { canChange, ensureLibrary, listColumnSets, listPrompts } from "@/lib/library";
import { formatDate } from "@/lib/client";
import { listPlaybooks } from "@/lib/playbooks";
import { figureFor } from "@/lib/workflow-figures";
import { Drawing } from "@/components/Drawing";
import { EmptyState } from "@/components/EmptyState";
import { ColumnSetCards, PromptCards } from "@/components/LibraryItems";
import { StandardFormList } from "@/components/StandardForms";
import { listForms } from "@/lib/standard-forms";
import { listClauses } from "@/lib/clauses";
import { ClauseLibrary } from "@/components/ClauseLibrary";
import { isAdmin } from "@/lib/roles";

const BUILT_IN = "Whitlock";
const Q_MAX = 200;

export const metadata = { title: "Library · Whitlock" };


export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const sp = await searchParams;
  const tab = ["columns", "prompts", "playbooks", "forms", "clauses"].includes(sp.tab ?? "") ? (sp.tab as string) : "workflows";
  const ctx = await requireOrgPage();
  await ensureLibrary(ctx.org.id);
  const q = (sp.q ?? "").slice(0, Q_MAX);
  const { workflows, prompts, sets, playbooks, forms, clauses } = await withOrg(ctx.org.id, async (db) => ({
    workflows: (await db.query<{ id: string; name: string; description: string; steps: WorkflowStep[] }>("SELECT id, name, description, steps FROM workflows WHERE NOT draft ORDER BY name")).rows,
    prompts: await listPrompts(db),
    sets: await listColumnSets(db),
    playbooks: await listPlaybooks(db),
    forms: await listForms(db),
    clauses: tab === "clauses" ? await listClauses(db, q) : [],
  }));
  const meta = (x: { id: string; created_by: string | null; author: string | null; updated_at: Date }) => ({
    id: x.id,
    author: x.created_by ? (x.author ?? "Former member") : BUILT_IN,
    updated: formatDate(x.updated_at),
    canChange: canChange(ctx, x.created_by),
  });

  const newPlaybook = (
    <Link className="btn" href="/library/playbooks/new" data-testid="pb-new">
      <Plus size={15} /> New playbook
    </Link>
  );

  return (
    <div className="page">
      <div className="topbar" />
      <div className="title-row">
        <h1 className="title">Library</h1>
      </div>
      <p className="lede">Reusable workflows, column sets, prompts, playbooks, standard forms and clauses for your firm.</p>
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
        <Link href="/library?tab=playbooks" className={tab === "playbooks" ? "on" : ""}>
          Playbooks
        </Link>
        <Link href="/library?tab=forms" className={tab === "forms" ? "on" : ""}>
          Standard forms
        </Link>
        <Link href="/library?tab=clauses" className={tab === "clauses" ? "on" : ""} data-testid="tab-clauses">
          Clauses
        </Link>
      </div>

      {tab === "forms" && (
        <div className="card">
          <p className="muted small">The firm&apos;s own forms. Open the other side&apos;s paper and use &quot;Compare with our form&quot; to see each clause side by side.</p>
          <StandardFormList forms={forms} admin={isAdmin(ctx.role)} />
        </div>
      )}
      {tab === "playbooks" && (
        <>
          <div className="row">
            <span className="muted small">Your firm&apos;s standard position on each clause. Check a contract against one from any file.</span>
            <span className="spacer" />
            {playbooks.length > 0 && newPlaybook}
          </div>
          <div className="cards drawn" data-testid="playbook-cards">
            {playbooks.map((p) => (
              <Link key={p.id} href={`/library/playbooks/${p.id}`} className="tile">
                <div className="tile-thumb">
                  <Drawing figure="playbook" />
                </div>
                <div className="tile-body">
                  <div className="tile-title">{p.name}</div>
                  <div className="tile-meta">
                    {p.contract_type || "Any contract"} · {p.rule_count} {p.rule_count === 1 ? "rule" : "rules"}
                  </div>
                  <div className="tile-desc">{p.description}</div>
                </div>
              </Link>
            ))}
          </div>
          {!playbooks.length && <EmptyState figure="playbook" title="No playbooks yet" action={newPlaybook} />}
        </>
      )}

      {tab === "workflows" && (
        <div className="cards drawn four">
          {workflows.map((w) => (
            <Link key={w.id} href={`/workflows/${w.id}`} className="tile">
              <div className="tile-thumb">
                <Drawing figure={figureFor(w.name)} />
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

      {tab === "clauses" && (
        <ClauseLibrary
          q={q}
          clauses={clauses.map((c) => ({
            id: c.id,
            name: c.name,
            kind: c.kind,
            notes: c.notes,
            body: c.body,
            source: c.source,
            source_document_id: c.source_document_id,
            source_vault_id: c.source_vault_id,
            author: c.created_by ? (c.author ?? "Former member") : BUILT_IN,
            updated: formatDate(c.updated_at),
            canChange: canChange(ctx, c.created_by),
          }))}
        />
      )}

      {tab === "prompts" && <PromptCards prompts={prompts.map((x) => ({ ...meta(x), title: x.title, prompt: x.prompt }))} />}
    </div>
  );
}
