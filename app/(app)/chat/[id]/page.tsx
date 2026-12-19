import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { aiMode } from "@/lib/ai";
import { getSharedChat } from "@/lib/chats";
import { canEditVault } from "@/lib/access";
import { query, withOrg } from "@/lib/db";
import { getFirmSettings } from "@/lib/orgs";
import { ThreadView } from "@/components/ThreadView";

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const data = await getSharedChat(ctx.org.id, ctx.user.id, id);
  if (!data) notFound();
  const vaultId = data.chat.vault_id;
  const mine = data.chat.user_id === ctx.user.id;
  const canSave = !!vaultId && (await withOrg(ctx.org.id, (db) => canEditVault(db, ctx.user.id, vaultId)));
  const allowed = await getFirmSettings(ctx.org.id);
  const owner = mine ? null : (await query<{ name: string }>("SELECT name FROM users WHERE id = $1", [data.chat.user_id]))[0];
  return (
    <ThreadView
      key={data.chat.id}
      demo={aiMode() === "demo"}
      allowed={allowed}
      readOnly={!mine}
      canSave={canSave}
      chat={{
        id: data.chat.id,
        title: data.chat.title,
        vault_id: data.chat.vault_id,
        vault_name: data.chat.vault_name,
        created_at: data.chat.created_at.toISOString(),
        shared: data.chat.shared,
        sources: { web: !!data.chat.sources.web, edgar: !!data.chat.sources.edgar },
        owner_name: owner?.name,
      }}
      messages={data.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources, steps: m.steps, mode: m.mode }))}
    />
  );
}
