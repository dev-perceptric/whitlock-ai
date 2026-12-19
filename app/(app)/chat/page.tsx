import Link from "next/link";
import { ArrowUpRight, Workflow } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import type { WorkflowStep } from "@/lib/templates";
import { StartThread } from "@/components/StartThread";
import { visibleVaultSql } from "@/lib/access";
import { getFirmSettings } from "@/lib/orgs";
import { checklistFor, STEP_TEXT, STEPS } from "@/lib/onboarding";
import { GettingStarted } from "@/components/Onboarding";

export const metadata = { title: "Assistant · Whitlock" };

export default async function AssistantHome({ searchParams }: { searchParams: Promise<{ vault?: string; mode?: string; prompt?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireOrgPage();
  const { vaults, workflows, prompt, checklist } = await withOrg(ctx.org.id, async (db) => {
    const vaults = await db.query<{ id: string; name: string }>(`SELECT v.id, v.name FROM vaults v WHERE ${visibleVaultSql("v", "$1")} ORDER BY v.name`, [ctx.user.id]);
    const workflows = await db.query<{ id: string; name: string; description: string; steps: WorkflowStep[] }>(
      "SELECT id, name, description, steps FROM workflows WHERE NOT draft ORDER BY updated_at DESC LIMIT 6",
    );
    const prompt = isUuid(sp.prompt)
      ? (await db.query<{ prompt: string }>("SELECT prompt FROM saved_prompts WHERE id = $1", [sp.prompt])).rows[0]?.prompt
      : undefined;
    return { vaults: vaults.rows, workflows: workflows.rows, prompt, checklist: await checklistFor(db, ctx.org.id, ctx.user.id) };
  });
  const allowed = await getFirmSettings(ctx.org.id);
  const fixed = vaults.find((v) => v.id === sp.vault) ?? null;

  return (
    <div className="assist-home">
      <div className="assist-brand">Whitlock</div>
      <div className="assist-col">
        <StartThread vaults={vaults} fixedVault={fixed} autoFocus initialMode={sp.mode === "draft" ? "draft" : "ask"} allowed={allowed} initialText={prompt} />
        <div className="disclaimer">Whitlock can make mistakes. Check answers against the cited sources.</div>
        {checklist && (
          <GettingStarted items={STEPS.map((k) => ({ key: k, ...STEP_TEXT[k], done: checklist.done[k] }))} sampleVaultId={checklist.sampleVaultId} />
        )}

        {workflows.length > 0 && (
          <div className="assist-section">
            <div className="assist-section-head">
              <h4>Workflows</h4>
              <Link href="/workflows" className="btn ghost sm">
                View all <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="wf-cards">
              {workflows.map((w) => (
                <Link key={w.id} href={`/workflows/${w.id}`} className="wf-card">
                  <div className="wf-top">
                    <span className="node-ic purple" style={{ width: 20, height: 20 }}>
                      <Workflow size={12} />
                    </span>
                    Workflow · {w.steps.length} {w.steps.length === 1 ? "step" : "steps"}
                  </div>
                  <div className="wf-name">{w.name}</div>
                  <div className="wf-desc">{w.description}</div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
