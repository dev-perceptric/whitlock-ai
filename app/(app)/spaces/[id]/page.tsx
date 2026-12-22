import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, History, Inbox, MessageCircleQuestion, MessageSquare, PenLine, Share2, UserRound, Users } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { canEditVault } from "@/lib/access";
import { canLead } from "@/lib/matters";
import { requireSpace, spaceItems } from "@/lib/spaces";
import { formatDate } from "@/lib/client";
import { Crumbs } from "@/components/Crumbs";
import { DeleteSpace, FileUpload, InviteGuest, RemoveItem, RevokeGuest } from "@/components/Spaces";

export const metadata = { title: "Space · Whitlock" };

const ACTIVITY_LIMIT = 100;
const QUESTION_LIMIT = 50;
const STATUS_LABEL: Record<string, string> = { invited: "Invited", active: "Active", revoked: "Revoked" };
const ACTION_LABEL: Record<string, string> = {
  "space.created": "created the Space",
  "space.renamed": "renamed the Space",
  "guest.invited": "invited",
  "guest.joined": "joined",
  "guest.viewed": "viewed the Space",
  "guest.revoked": "revoked",
  "document.shared": "shared",
  "chat.shared": "shared",
  "draft.shared": "shared",
  "document.removed": "removed a file",
  "chat.removed": "removed a thread",
  "draft.removed": "removed a draft",
  "document.downloaded": "downloaded",
  "draft.downloaded": "downloaded",
  "upload.added": "uploaded",
  "upload.filed": "filed",
  "upload.dismissed": "dismissed",
  "question.asked": "asked",
};

async function load(orgId: string, userId: string, role: Parameters<typeof canLead>[2], id: string) {
  return withOrg(orgId, async (db) => {
    const space = await requireSpace(db, userId, id);
    const items = await spaceItems(db, id);
    const guests = await db.query<{ id: string; email: string; name: string; status: string; last_seen_at: Date | null }>(
      "SELECT id, email, name, status, last_seen_at FROM space_guests WHERE space_id = $1 ORDER BY status = 'revoked', created_at",
      [id],
    );
    const uploads = await db.query<{ id: string; filename: string; size_bytes: string; created_at: Date; guest: string | null }>(
      `SELECT u.id, u.filename, u.size_bytes, u.created_at, g.email AS guest
         FROM space_uploads u LEFT JOIN space_guests g ON g.id = u.guest_id
        WHERE u.space_id = $1 AND u.status = 'new' ORDER BY u.created_at`,
      [id],
    );
    const questions = await db.query<{ id: string; question: string; answer: string; created_at: Date; guest: string | null }>(
      `SELECT q.id, q.question, q.answer, q.created_at, g.email AS guest
         FROM space_questions q LEFT JOIN space_guests g ON g.id = q.guest_id
        WHERE q.space_id = $1 ORDER BY q.created_at DESC LIMIT $2`,
      [id, QUESTION_LIMIT],
    );
    const activity = await db.query<{ id: string; action: string; target: string; created_at: Date; who: string | null }>(
      `SELECT a.id, a.action, a.target, a.created_at, COALESCE(u.name, g.email) AS who
         FROM space_activity a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN space_guests g ON g.id = a.guest_id
        WHERE a.space_id = $1 ORDER BY a.created_at DESC, a.id DESC LIMIT $2`,
      [id, ACTIVITY_LIMIT],
    );
    const vaults = await db.query<{ id: string; name: string }>("SELECT id, name FROM vaults WHERE matter_id = $1 ORDER BY name", [space.matter_id]);
    const editable = await Promise.all(vaults.rows.map((v) => canEditVault(db, userId, v.id)));
    return {
      space,
      items,
      guests: guests.rows,
      uploads: uploads.rows,
      questions: questions.rows,
      activity: activity.rows,
      vaults: vaults.rows.filter((_, i) => editable[i]),
      lead: await canLead(db, userId, role, space.matter_id),
    };
  });
}

async function loadOrNull(...args: Parameters<typeof load>) {
  try {
    return await load(...args);
  } catch (err) {
    if (err instanceof HttpError) return null;
    throw err;
  }
}

export default async function SpacePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrgPage();
  const { id } = await params;
  const data = await loadOrNull(ctx.org.id, ctx.user.id, ctx.role, id);
  if (!data) notFound();
  const { space, items, guests, uploads, questions, activity, vaults, lead } = data;
  const open = space.matter_status === "open";
  const empty = !items.documents.length && !items.chats.length && !items.drafts.length;

  return (
    <div className="page">
      <div className="topbar">
        <Crumbs path={[{ href: `/matters/${space.matter_id}`, label: space.matter_name }]} />
        <span className="spacer" />
        {lead && <DeleteSpace spaceId={space.id} matterId={space.matter_id} />}
      </div>
      <div className="title-row">
        <h1 className="title">{space.name}</h1>
      </div>
      <p className="lede">{space.description || "Guests see only what you share here."}</p>
      {!open && <div className="alert warn">This matter is closed. Guests can still view the Space, but you cannot change it.</div>}

      <div className="grid-2">
        <div className="card" data-testid="space-items">
          <h2>
            <Share2 size={16} /> Shared with guests
          </h2>
          {empty && <div className="muted small">Nothing shared yet. Use &ldquo;Add to Space&rdquo; on a file, thread or draft filed under this matter.</div>}
          {items.documents.map((d) => (
            <div key={d.item_id} className="name matter-line">
              <FileText size={15} />
              <span className="ellipsis">{d.filename}</span>
              {open && <RemoveItem spaceId={space.id} itemId={d.item_id} label={d.filename} />}
            </div>
          ))}
          {items.chats.map((c) => (
            <div key={c.item_id} className="name matter-line">
              <MessageSquare size={15} />
              <Link href={`/chat/${c.id}`} className="ellipsis">
                {c.title}
              </Link>
              {open && <RemoveItem spaceId={space.id} itemId={c.item_id} label={c.title} />}
            </div>
          ))}
          {items.drafts.map((d) => (
            <div key={d.item_id} className="name matter-line">
              <PenLine size={15} />
              <span className="ellipsis">Draft · {d.title}</span>
              {open && <RemoveItem spaceId={space.id} itemId={d.item_id} label={`draft ${d.title}`} />}
            </div>
          ))}
        </div>

        <div className="card" data-testid="space-guests">
          <h2>
            <Users size={16} /> Guests
          </h2>
          {guests.length === 0 && <div className="muted small">No guests yet.</div>}
          {guests.map((g) => (
            <div key={g.id} className="name matter-line">
              <UserRound size={15} />
              <span className="ellipsis">
                {g.name ? `${g.name} · ` : ""}
                {g.email}
              </span>
              <span className={`pill ${g.status === "active" ? "green" : ""}`}>{STATUS_LABEL[g.status] ?? g.status}</span>
              {g.status !== "revoked" && <RevokeGuest spaceId={space.id} guestId={g.id} email={g.email} />}
            </div>
          ))}
          {open && <InviteGuest spaceId={space.id} />}
        </div>
      </div>

      <div className="card" data-testid="space-inbox">
        <h2>
          <Inbox size={16} /> Guest uploads
        </h2>
        {uploads.length === 0 && <div className="muted small">Files guests upload wait here until you file them into a Vault.</div>}
        {uploads.map((u) => (
          <div key={u.id} className="name matter-line">
            <a href={`/api/spaces/${space.id}/uploads/${u.id}/file`} className="ellipsis">
              {u.filename}
            </a>
            <span className="dim small">
              {u.guest ?? "Removed guest"} · {formatDate(u.created_at)}
            </span>
            {open && <FileUpload spaceId={space.id} uploadId={u.id} vaults={vaults} />}
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="card" data-testid="space-questions">
          <h2>
            <MessageCircleQuestion size={16} /> Guest questions
          </h2>
          {questions.length === 0 && <div className="muted small">Guests can ask questions about the shared files. Answers use those files only.</div>}
          {questions.map((q) => (
            <details key={q.id} className="space-q">
              <summary>
                <b>{q.question}</b> <span className="dim small">{q.guest ?? "Removed guest"} · {formatDate(q.created_at)}</span>
              </summary>
              <div className="small space-answer">{q.answer}</div>
            </details>
          ))}
        </div>
        <div className="card" data-testid="space-activity">
          <h2>
            <History size={16} /> Activity
          </h2>
          {activity.map((a) => (
            <div key={a.id} className="small activity-line">
              <span className="dim">{formatDate(a.created_at)}</span> <b>{a.who ?? "Someone"}</b> {ACTION_LABEL[a.action] ?? a.action} {a.target}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
