import { notFound } from "next/navigation";
import { Check, ChartNoAxesColumn, Clock, FileText, ListChecks, ShieldCheck, SkipForward, UserRound } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { canEditPlaybook, getPlaybook } from "@/lib/playbooks";
import { ruleStats, SKIP_FLAG_AT, usuallySkipped } from "@/lib/playbook-choices";
import { otherMembers, visibleVaults } from "@/lib/playbook-pages";
import { sampleFiles } from "@/lib/workflows";
import { formatDate } from "@/lib/client";
import { Crumbs } from "@/components/Crumbs";
import { Meta, MetaItem } from "@/components/Meta";
import { CheckVault, PlaybookEditor, RulePositions } from "@/components/Playbooks";

export const metadata = { title: "Playbook · Whitlock" };

export default async function PlaybookPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  if (!isUuid(id)) notFound();
  const data = await withOrg(ctx.org.id, async (db) => {
    const pb = await getPlaybook(db, id);
    if (!pb) return null;
    return { pb, stats: await ruleStats(db, pb.id), people: await otherMembers(db, ctx.org.id, ctx.user.id), vaults: await visibleVaults(db, ctx.user.id) };
  });
  if (!data) notFound();
  const { pb } = data;
  const canEdit = canEditPlaybook(ctx, pb);
  const files = canEdit ? await sampleFiles(ctx.org.id, ctx.user.id) : [];

  return (
    <div className="page">
      <div className="topbar">
        <Crumbs path={[{ href: "/library?tab=playbooks", label: "Playbooks" }]} />
      </div>
      <div className="title-row">
        <h1 className="title">{pb.name}</h1>
      </div>
      <Meta className="page-meta">
        <MetaItem icon={FileText} label="Contract type">
          {pb.contract_type || "Any contract"}
        </MetaItem>
        <MetaItem icon={ListChecks} label="Rules">
          {pb.rule_count} {pb.rule_count === 1 ? "rule" : "rules"}
        </MetaItem>
        <MetaItem icon={UserRound} label="Written by">
          {pb.author ?? "Former member"}
        </MetaItem>
        <MetaItem icon={Clock} label="Last changed">
          {formatDate(pb.updated_at)}
        </MetaItem>
      </Meta>
      <div className="card">
        <h2>
          <ShieldCheck size={16} /> Check a whole Vault
        </h2>
        <CheckVault playbookId={pb.id} vaults={data.vaults} />
      </div>
      {Object.keys(data.stats).length > 0 && (
        <div className="card" data-testid="playbook-stats">
          <h2>
            <ChartNoAxesColumn size={16} /> How your firm uses these rules
          </h2>
          <p className="muted small">Counts of suggested fixes people applied or skipped. A rule skipped {SKIP_FLAG_AT} or more times, and more often than applied, is flagged.</p>
          <table className="dtable">
            <tbody>
              {pb.rules.map((r, i) => {
                const st = r.id ? data.stats[r.id] : undefined;
                if (!st) return null;
                return (
                  <tr key={r.id ?? i} data-testid="rule-stat">
                    <td>{r.clause}</td>
                    <td className="small">
                      <Meta className="tight">
                        <MetaItem icon={Check} label="Fixes applied">
                          {st.accepted} applied
                        </MetaItem>
                        <MetaItem icon={SkipForward} label="Fixes skipped">
                          {st.skipped} skipped
                        </MetaItem>
                      </Meta>
                    </td>
                    <td className="small">
                      {usuallySkipped(st) && (
                        <span className="pill amber" data-testid="rule-flag">
                          Usually skipped. Consider changing this rule{canEdit ? " below" : ""}.
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {canEdit ? (
        <PlaybookEditor
          id={pb.id}
          initial={{ name: pb.name, contractType: pb.contract_type, description: pb.description, rules: pb.rules, editors: pb.editors }}
          files={files}
          people={data.people}
          canDelete={canEdit}
        />
      ) : (
        <div className="card" data-testid="playbook-view">
          {pb.description && <p>{pb.description}</p>}
          {pb.rules.map((r, i) => (
            <div className="rule-card" key={r.id ?? i}>
              <strong>{r.clause}</strong>
              <RulePositions rule={r} />
              {r.sample && <div className="pb-quote">{r.sample}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
