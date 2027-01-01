import Link from "next/link";
import { redirect } from "next/navigation";
import { BookCheck, BookMarked, Columns3, FileCheck, FileText, ListChecks, MessageSquareText, Plus } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { canChange, ensureLibrary, listColumnSets, listPrompts } from "@/lib/library";
import { formatDate } from "@/lib/client";
import { listPlaybooks } from "@/lib/playbooks";
import { Drawing } from "@/components/Drawing";
import { EmptyState } from "@/components/EmptyState";
import { Meta, MetaItem } from "@/components/Meta";
import { ColumnSetCards, PromptCards } from "@/components/LibraryItems";
import { StandardFormList } from "@/components/StandardForms";
import { listForms } from "@/lib/standard-forms";
import { listClauses } from "@/lib/clauses";
import { ClauseLibrary } from "@/components/ClauseLibrary";
import { isAdmin } from "@/lib/roles";

const BUILT_IN = "Whitlock";
const Q_MAX = 200;

const TABS = [
  { key: "playbooks", label: "Playbooks", icon: BookCheck },
  { key: "clauses", label: "Clauses", icon: BookMarked },
  { key: "prompts", label: "Prompts", icon: MessageSquareText },
  { key: "columns", label: "Column sets", icon: Columns3 },
  { key: "forms", label: "Standard forms", icon: FileCheck },
] as const;

export const metadata = { title: "Library · Whitlock" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const sp = await searchParams;
  // Workflows have their own page. Old links to them here still work.
  if (sp.tab === "workflows") redirect("/workflows");
  const tab = TABS.find((t) => t.key === sp.tab)?.key ?? TABS[0].key;
  const ctx = await requireOrgPage();
  await ensureLibrary(ctx.org.id);
  const q = (sp.q ?? "").slice(0, Q_MAX);
  const { clauseCount, prompts, sets, playbooks, forms, clauses } = await withOrg(ctx.org.id, async (db) => ({
    clauseCount: (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM clauses")).rows[0].n,
    prompts: await listPrompts(db),
    sets: await listColumnSets(db),
    playbooks: await listPlaybooks(db),
    forms: await listForms(db, ctx.user.id),
    clauses: tab === "clauses" ? await listClauses(db, ctx.user.id, q) : [],
  }));
  const meta = (x: { id: string; created_by: string | null; author: string | null; updated_at: Date }) => ({
    id: x.id,
    author: x.created_by ? (x.author ?? "Former member") : BUILT_IN,
    updated: x.created_by ? formatDate(x.updated_at) : "",
    canChange: canChange(ctx, x.created_by),
  });
  const counts: Record<(typeof TABS)[number]["key"], number> = { playbooks: playbooks.length, clauses: clauseCount, prompts: prompts.length, columns: sets.length, forms: forms.length };

  const newPlaybook = (
    <Link className="btn" href="/library/playbooks/new" data-testid="pb-new">
      <Plus size={15} /> New playbook
    </Link>
  );

  return (
    <div className="page">
      <div className="title-row list-head">
        <h1 className="title">Library</h1>
      </div>
      <nav className="tabs" aria-label="In the Library">
        {TABS.map((t) => (
          <Link key={t.key} href={`/library?tab=${t.key}`} className={tab === t.key ? "on" : ""} aria-current={tab === t.key ? "page" : undefined} data-testid={`tab-${t.key}`}>
            <t.icon size={15} /> {t.label} {counts[t.key] > 0 && <span className="n">{counts[t.key]}</span>}
          </Link>
        ))}
      </nav>

      {tab === "forms" && (
        <>
          {forms.length > 0 && <p className="lib-hint">Open the other side&apos;s paper and choose Compare with our form to see each clause side by side.</p>}
          <StandardFormList forms={forms} admin={isAdmin(ctx.role)} />
        </>
      )}
      {tab === "playbooks" && (
        <>
          {playbooks.length > 0 && (
            <div className="row lib-bar">
              <span className="lib-hint">Your firm&apos;s position on each clause. Check a contract against one from any file.</span>
              <span className="spacer" />
              {newPlaybook}
            </div>
          )}
          <div className="cards drawn four" data-testid="playbook-cards">
            {playbooks.map((p) => (
              <Link key={p.id} href={`/library/playbooks/${p.id}`} className="tile">
                <div className="tile-thumb">
                  <Drawing figure="playbook" />
                </div>
                <div className="tile-body">
                  <div className="tile-title">{p.name}</div>
                  <Meta className="tile-facts">
                    <MetaItem icon={FileText} label="Contract type">
                      {p.contract_type || "Any contract"}
                    </MetaItem>
                    <MetaItem icon={ListChecks} label="Rules">
                      {p.rule_count}
                    </MetaItem>
                  </Meta>
                  <div className="tile-desc">{p.description}</div>
                </div>
              </Link>
            ))}
          </div>
          {!playbooks.length && (
            <EmptyState figure="playbook" title="No playbooks yet" action={newPlaybook}>
              Your firm&apos;s position on each clause, so any contract can be checked against it.
            </EmptyState>
          )}
        </>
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
            updated: c.created_by ? formatDate(c.updated_at) : "",
            canChange: canChange(ctx, c.created_by),
          }))}
        />
      )}

      {tab === "prompts" && <PromptCards prompts={prompts.map((x) => ({ ...meta(x), title: x.title, prompt: x.prompt }))} />}
    </div>
  );
}
