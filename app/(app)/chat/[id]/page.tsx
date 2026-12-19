import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { aiMode } from "@/lib/ai";
import { getChat } from "@/lib/chats";
import { ThreadView } from "@/components/ThreadView";

export default async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireOrgPage();
  const data = await getChat(ctx.org.id, ctx.user.id, id);
  if (!data) notFound();
  return (
    <ThreadView
      key={data.chat.id}
      demo={aiMode() === "demo"}
      chat={{ ...data.chat, created_at: data.chat.created_at.toISOString() }}
      messages={data.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources }))}
    />
  );
}
