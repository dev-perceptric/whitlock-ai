import Link from "next/link";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { aiMode, MODEL } from "@/lib/ai";
import { formatDate } from "@/lib/client";
import { listMembers } from "@/lib/orgs";
import { DeleteButton, QuickForm } from "@/components/forms";
import { RenameFirm } from "@/components/RenameFirm";

export const metadata = { title: "Settings · Whitlock" };

export default async function SettingsPage() {
  const ctx = await requireOrgPage();
  const admin = isAdmin(ctx.role);
  const members = await listMembers(ctx.org.id);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <div className="sub">
            {ctx.org.name} · you are {ctx.role === "member" ? "a member" : `an ${ctx.role}`}
          </div>
        </div>
        {admin && (
          <Link href="/settings/audit" className="btn secondary">
            Audit log
          </Link>
        )}
      </div>

      {admin && (
        <div className="card">
          <h2 style={{ marginBottom: 12 }}>Firm</h2>
          <RenameFirm current={ctx.org.name} />
        </div>
      )}

      <div className="card">
        <h2 style={{ marginBottom: 12 }}>Members</h2>
        <div className="list" style={{ marginBottom: admin ? 16 : 0 }}>
          {members.map((m) => (
            <div className="list-item" key={m.user_id}>
              <div style={{ flex: 1 }}>
                <div className="title">{m.name}</div>
                <div className="muted small">{m.email}</div>
              </div>
              <span className="badge">{m.role}</span>
              <span className="muted small">since {formatDate(m.created_at)}</span>
              {admin && m.role !== "owner" && m.user_id !== ctx.user.id && (
                <DeleteButton url={`/api/org/members/${m.user_id}`} confirmText={`Remove ${m.name} from ${ctx.org.name}?`} label="Remove" />
              )}
            </div>
          ))}
        </div>
        {admin && (
          <>
            <h3 style={{ marginBottom: 8 }}>Add a member</h3>
            <QuickForm
              action="/api/org/members"
              submitLabel="Add member"
              fields={[
                { name: "email", label: "Email", type: "email", required: true },
                { name: "name", label: "Name", hint: "Needed only if they don't have a Whitlock account yet." },
                {
                  name: "password",
                  label: "Temporary password",
                  type: "password",
                  hint: "Needed only for a new account. Share it with them privately.",
                },
              ]}
            />
          </>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginBottom: 8 }}>AI</h2>
        {aiMode() === "claude" ? (
          <p>
            Connected to Claude (<code>{MODEL}</code>). Answers cite your documents. Always check AI output before relying on it.
          </p>
        ) : (
          <div className="alert warn" style={{ marginBottom: 0 }}>
            Demo mode: no <code>ANTHROPIC_API_KEY</code> is set on the server, so answers are simple keyword matches. Set the key and restart to
            use Claude.
          </div>
        )}
      </div>
    </div>
  );
}

