import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { firmAiMode } from "@/lib/firm-ai";
import { getSharedChat } from "@/lib/chats";
import { isRunning } from "@/lib/chat-runs";
import { canEditVault, visibleVaultSql } from "@/lib/access";
import { query, withOrg } from "@/lib/db";
import { outsideAllowed } from "@/lib/orgs";
import { pickSources } from "@/lib/sources";
import { ThreadView } from "@/components/ThreadView";
import { listPlans } from "@/lib/task-plans";

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const data = await getSharedChat(ctx.org.id, ctx.user.id, id);
  if (!data) notFound();
  const vaultId = data.chat.vault_id;
  const mine = data.chat.user_id === ctx.user.id;
  const canSave = !!vaultId && (await withOrg(ctx.org.id, (db) => canEditVault(db, ctx.user.id, vaultId)));
  const allowed = await outsideAllowed(ctx.org.id);
  const saveVaults = allowed.edgar
    ? await withOrg(ctx.org.id, async (db) => {
        const seen = await db.query<{ id: string; name: string }>(`SELECT v.id, v.name FROM vaults v WHERE ${visibleVaultSql("v", "$1")} ORDER BY v.name`, [ctx.user.id]);
        const ok = await Promise.all(seen.rows.map((v) => canEditVault(db, ctx.user.id, v.id)));
        return seen.rows.filter((_, i) => ok[i]);
      })
    : [];
  const plans = (await listPlans(ctx.org.id, data.chat.id)).map((p) => ({
    id: p.id,
    chat_id: p.chat_id,
    message_id: p.message_id,
    kind: p.kind,
    question: p.question,
    steps: p.steps,
    status: p.status,
    current: p.current,
    notes: p.notes,
    speed: p.speed,
    tokens: p.tokens,
    table_id: p.table_id,
    memo_id: p.memo_id,
    error: p.error,
  }));
  const owner = mine ? null : (await query<{ name: string }>("SELECT name FROM users WHERE id = $1", [data.chat.user_id]))[0];
  return (
    <ThreadView
      key={data.chat.id}
      demo={(await firmAiMode(ctx.org.id)) === "demo"}
      allowed={allowed}
      readOnly={!mine}
      running={mine && isRunning(data.chat.id)}
      canSave={canSave}
      saveVaults={saveVaults}
      plans={plans}
      chat={{
        id: data.chat.id,
        title: data.chat.title,
        vault_id: data.chat.vault_id,
        vault_name: data.chat.vault_name,
        created_at: data.chat.created_at.toISOString(),
        shared: data.chat.shared,
        sources: pickSources(data.chat.sources),
        owner_name: owner?.name,
        matter_id: data.chat.matter_id,
      }}
      messages={data.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, edited: m.edited, sources: m.sources, steps: m.steps, notes: m.notes, mode: m.mode }))}
    />
  );
}
