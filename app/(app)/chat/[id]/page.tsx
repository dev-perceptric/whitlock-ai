import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { getChat } from "@/lib/chats";
import { ChatView } from "@/components/ChatView";
import { DeleteButton } from "@/components/forms";

export default async function ChatPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const ctx = await requireOrgPage();
  const data = await getChat(ctx.org.id, ctx.user.id, id);
  if (!data) notFound();

  return (
    <div className="chat">
      <div className="chat-head row">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="crumbs" style={{ marginBottom: 2 }}>
            <Link href="/chat">Chat</Link>
            {data.chat.vault_id && data.chat.vault_name && (
              <>
                {" "}
                · Vault: <Link href={`/vault/${data.chat.vault_id}`}>{data.chat.vault_name}</Link>
              </>
            )}
          </div>
          <h3 style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{data.chat.title}</h3>
        </div>
        <DeleteButton url={`/api/chats/${data.chat.id}`} confirmText="Delete this chat?" redirectTo="/chat" />
      </div>
      <ChatView
        chatId={data.chat.id}
        initialError={typeof error === "string" ? error.slice(0, 300) : undefined}
        messages={data.messages.map((m) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources }))}
      />
    </div>
  );
}
