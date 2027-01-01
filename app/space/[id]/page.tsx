import { notFound } from "next/navigation";
import { Download, FileText, MessageSquare, PenLine } from "lucide-react";
import { Logo } from "@/components/Logo";
import { withOrg } from "@/lib/db";
import { guestForSpace } from "@/lib/guests";
import { getSpace, noteGuestView, spaceItems } from "@/lib/spaces";
import { Markdown } from "@/components/Markdown";
import { GuestAsk, GuestSignOut, GuestUpload } from "@/components/GuestSpace";

export const metadata = { title: "Space · Whitlock" };
export const dynamic = "force-dynamic";

const QUESTION_LIMIT = 20;

/** The guest view of a Space: only what the firm shared, no firm navigation. */
export default async function GuestSpacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guest = await guestForSpace(id);
  if (!guest) notFound();
  await noteGuestView(guest);
  const data = await withOrg(guest.orgId, async (db) => {
    const space = await getSpace(db, id);
    if (!space) return null;
    const firm = await db.query<{ name: string }>("SELECT name FROM organizations WHERE id = $1", [guest.orgId]);
    const asked = await db.query<{ id: string; question: string; answer: string; sources: { n: number; filename: string; page: number }[] }>(
      "SELECT id, question, answer, sources FROM space_questions WHERE space_id = $1 AND guest_id = $2 ORDER BY created_at DESC LIMIT $3",
      [id, guest.guestId, QUESTION_LIMIT],
    );
    return { space, firm: firm.rows[0]?.name ?? "", items: await spaceItems(db, id), asked: asked.rows };
  });
  if (!data) notFound();
  const { space, firm, items, asked } = data;
  const ready = items.documents.filter((d) => d.status === "ready");

  return (
    <div className="guest">
      <header className="guest-head">
        <div className="brand"><Logo /></div>
        <span className="dim small">Shared by {firm}</span>
        <span className="spacer" />
        <span className="small">{guest.email}</span>
        <GuestSignOut spaceId={id} />
      </header>
      <main className="guest-main">
        <h1 className="title">{space.name}</h1>
        {space.description && <p className="lede">{space.description}</p>}

        <section className="card" data-testid="guest-files">
          <h2>Files</h2>
          {items.documents.length === 0 && <div className="muted small">No files shared yet.</div>}
          {items.documents.map((d) => (
            <a key={d.id} className="name matter-line" href={`/api/guest/documents/${d.id}/file?space=${id}`}>
              <FileText size={15} />
              <span className="ellipsis">{d.filename}</span>
              <Download size={14} />
            </a>
          ))}
        </section>

        {items.drafts.length > 0 && (
          <section className="card" data-testid="guest-drafts">
            <h2>Drafts</h2>
            {items.drafts.map((d) => (
              <details key={d.id} className="space-q">
                <summary>
                  <PenLine size={15} /> {d.title}{" "}
                  <a className="btn ghost sm" href={`/api/guest/drafts/${d.id}?space=${id}`}>
                    <Download size={14} /> Word
                  </a>
                </summary>
                <Markdown text={d.content} />
              </details>
            ))}
          </section>
        )}

        {items.chats.length > 0 && (
          <section className="card" data-testid="guest-threads">
            <h2>Threads</h2>
            {items.chats.map((c) => (
              <details key={c.id} className="space-q">
                <summary>
                  <MessageSquare size={15} /> {c.title}
                </summary>
                {c.messages.map((m, i) => (
                  <div key={i} className={m.role === "user" ? "guest-msg-user" : "guest-msg-ai"}>
                    <Markdown text={m.content} />
                  </div>
                ))}
              </details>
            ))}
          </section>
        )}

        <section className="card">
          <h2>Ask about these files</h2>
          <GuestAsk spaceId={id} canAsk={ready.length > 0} asked={asked} />
        </section>

        <section className="card">
          <h2>Send files to {firm}</h2>
          <GuestUpload spaceId={id} />
        </section>
      </main>
    </div>
  );
}
