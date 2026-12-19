import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { StartChat } from "@/components/StartChat";

export const metadata = { title: "Chat · Whitlock" };

export default async function ChatHome() {
  const ctx = await requireOrgPage();
  const { vaults, chats } = await withOrg(ctx.org.id, async (db) => {
    const vaults = await db.query<{ id: string; name: string }>("SELECT id, name FROM vaults ORDER BY name");
    const chats = await db.query<{ id: string; title: string; updated_at: Date; vault_name: string | null }>(
      `SELECT c.id, c.title, c.updated_at, v.name AS vault_name
         FROM chats c LEFT JOIN vaults v ON v.id = c.vault_id
        WHERE c.user_id = $1 ORDER BY c.updated_at DESC LIMIT 50`,
      [ctx.user.id],
    );
    return { vaults: vaults.rows, chats: chats.rows };
  });

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Good to see you, {ctx.user.name.split(" ")[0]}.</h1>
          <div className="sub">Ask a question. Pick a Vault to get answers with citations from your files.</div>
        </div>
      </div>
      <div className="card" style={{ marginBottom: 24 }}>
        <StartChat vaults={vaults} />
      </div>
      <h2 style={{ marginBottom: 10 }}>Recent chats</h2>
      {chats.length === 0 ? (
        <div className="empty">No chats yet.</div>
      ) : (
        <div className="list">
          {chats.map((c) => (
            <div className="list-item" key={c.id}>
              <Link href={`/chat/${c.id}`} className="title" style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {c.title}
              </Link>
              {c.vault_name && <span className="badge">{c.vault_name}</span>}
              <span className="muted small">{formatDate(c.updated_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
