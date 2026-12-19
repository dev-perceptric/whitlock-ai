import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { canEditPlaybook, getPlaybook } from "@/lib/playbooks";
import { ruleStats, SKIP_FLAG_AT, usuallySkipped } from "@/lib/playbook-choices";
import { otherMembers, visibleVaults } from "@/lib/playbook-pages";
import { sampleFiles } from "@/lib/workflows";
import { formatDate } from "@/lib/client";
import { CheckVault, PlaybookEditor } from "@/components/Playbooks";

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
        <div className="crumb">
          <Link href="/library?tab=playbooks" className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href="/library?tab=playbooks">Playbooks</Link>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">{pb.name}</h1>
      </div>
      <p className="lede">
        {pb.contract_type || "Any contract"} · {pb.rule_count} rules · {pb.author ?? "Former member"} · updated {formatDate(pb.updated_at)}
      </p>
      <div className="card">
        <h2>Check contracts</h2>
        <p className="muted small">Open any file in a Vault and use &quot;Check against playbook&quot;, or check every file in a Vault at once.</p>
        <CheckVault playbookId={pb.id} vaults={data.vaults} />
      </div>
      {Object.keys(data.stats).length > 0 && (
        <div className="card" data-testid="playbook-stats">
          <h2>How your firm uses these rules</h2>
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
                      Applied {st.accepted} · Skipped {st.skipped}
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
              {r.preferred && <div className="small"><b>Preferred:</b> {r.preferred}</div>}
              {r.fallback && <div className="small"><b>Fallback:</b> {r.fallback}</div>}
              {r.never && <div className="small"><b>Never OK:</b> {r.never}</div>}
              {r.sample && <div className="pb-quote">{r.sample}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
