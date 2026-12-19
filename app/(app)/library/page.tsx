import Link from "next/link";
import { MessageSquare, Table2, Workflow } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { COLUMN_SETS, KIND_LABEL } from "@/lib/presets";
import type { WorkflowStep } from "@/lib/templates";

export const metadata = { title: "Library · Whitlock" };

const PROMPTS = [
  { title: "Summarize a contract", prompt: "Summarize the key terms of this agreement in a table: parties, term, payment, termination, liability, and governing law." },
  { title: "Find change of control", prompt: "Which agreements have a change of control clause? Quote each one and say what triggers it." },
  { title: "Draft a client email", prompt: "Draft a short email to the client explaining the main risks in these documents, in plain English." },
  { title: "Compare two versions", prompt: "Compare the indemnification clauses across these agreements and list the differences." },
  { title: "Build a chronology", prompt: "Build a timeline of key events with dates, from all the documents in this Vault, citing each one." },
  { title: "Spot missing terms", prompt: "Which standard terms are missing from these NDAs (term, exclusions, return of information, remedies)?" },
];

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab === "columns" || sp.tab === "prompts" ? sp.tab : "workflows";
  const ctx = await requireOrgPage();
  const workflows = await withOrg(ctx.org.id, async (db) =>
    (await db.query<{ id: string; name: string; description: string; steps: WorkflowStep[] }>("SELECT id, name, description, steps FROM workflows ORDER BY name")).rows,
  );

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

      {tab === "columns" && (
        <div className="cards">
          {COLUMN_SETS.map((s) => (
            <div key={s.id} className="tile" style={{ cursor: "default" }}>
              <div className="tile-thumb">
                <Table2 size={28} strokeWidth={1.3} />
              </div>
              <div className="tile-body">
                <div className="tile-title">{s.name}</div>
                <div className="tile-meta">{s.columns.length} columns</div>
                <div className="tile-desc">{s.columns.map((c) => `${c.label} (${KIND_LABEL[c.kind]})`).join(" · ")}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "prompts" && (
        <div className="cards">
          {PROMPTS.map((p) => (
            <div key={p.title} className="tile" style={{ cursor: "default" }}>
              <div className="tile-body">
                <div className="row" style={{ marginBottom: 6 }}>
                  <MessageSquare size={15} style={{ color: "var(--muted)" }} />
                  <div className="tile-title">{p.title}</div>
                </div>
                <div className="small muted">{p.prompt}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      {tab === "columns" && <p className="muted small" style={{ marginTop: 16 }}>Add a column set from any review table with Add column.</p>}
      {tab === "prompts" && <p className="muted small" style={{ marginTop: 16 }}>Copy a prompt into a new thread with a Vault attached.</p>}
    </div>
  );
}
