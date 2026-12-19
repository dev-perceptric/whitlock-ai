import Link from "next/link";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { aiMode, MODEL } from "@/lib/ai";
import { formatDate } from "@/lib/client";
import { getFirmSettings, listMembers } from "@/lib/orgs";
import { SourceSettings } from "@/components/SourceSettings";
import { DeleteButton, QuickForm } from "@/components/forms";
import { RenameFirm } from "@/components/RenameFirm";
import { initials } from "@/lib/initials";

export const metadata = { title: "Settings · Whitlock" };

export default async function SettingsPage() {
  const ctx = await requireOrgPage();
  const admin = isAdmin(ctx.role);
  const members = await listMembers(ctx.org.id);
  const sources = await getFirmSettings(ctx.org.id);

  return (
    <div className="page narrow">
      <div className="topbar">
        <span className="spacer" />
        {admin && (
          <Link href="/settings/audit" className="btn secondary">
            Audit log
          </Link>
        )}
      </div>
      <div className="title-row">
        <h1 className="title">Settings</h1>
      </div>
      <p className="lede">
        {ctx.org.name} · you are{" "}
        {ctx.role === "member" ? "a member" : `an ${ctx.role}`}
      </p>

      {admin && (
        <div className="card">
          <h2>Firm</h2>
          <RenameFirm current={ctx.org.name} />
        </div>
      )}

      <div className="card">
        <h2>Outside sources</h2>
        <SourceSettings initial={sources} canChange={admin} />
      </div>

      <div className="card">
        <h2>Members</h2>
        <table className="dtable" style={{ marginBottom: admin ? 24 : 0 }}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Joined</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.user_id}>
                <td>
                  <div className="name">
                    <span className="avatar light">{initials(m.name)}</span>
                    <span>
                      <div>{m.name}</div>
                      <div className="muted small">{m.email}</div>
                    </span>
                  </div>
                </td>
                <td>
                  <span className="pill">{m.role}</span>
                </td>
                <td className="dim">{formatDate(m.created_at)}</td>
                <td className="num">
                  {admin && m.role !== "owner" && m.user_id !== ctx.user.id && (
                    <DeleteButton
                      url={`/api/org/members/${m.user_id}`}
                      confirmText={`Remove ${m.name} from ${ctx.org.name}?`}
                      label="Remove"
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {admin && (
          <>
            <h3
              style={{
                marginBottom: 10,
                fontFamily: "var(--serif)",
                fontSize: 18,
              }}
            >
              Add a member
            </h3>
            <QuickForm
              action="/api/org/members"
              submitLabel="Add member"
              fields={[
                {
                  name: "email",
                  label: "Email",
                  type: "email",
                  required: true,
                  autoComplete: "off",
                },
                {
                  name: "name",
                  label: "Name",
                  hint: "Needed only if they don't have a Whitlock account yet.",
                  autoComplete: "off",
                },
                {
                  name: "password",
                  label: "Temporary password",
                  type: "password",
                  autoComplete: "new-password",
                  hint: "Needed only for a new account. Share it with them privately.",
                },
              ]}
            />
          </>
        )}
      </div>

      <div className="card">
        <h2>AI</h2>
        {aiMode() === "claude" ? (
          <p>
            Connected to Claude (<code>{MODEL}</code>). Answers cite your
            documents. Always check AI output before relying on it.
          </p>
        ) : (
          <div className="alert warn" style={{ marginBottom: 0 }}>
            Demo mode: no <code>ANTHROPIC_API_KEY</code> is set on the server,
            so answers are simple keyword matches. Set the key and restart to
            use Claude.
          </div>
        )}
      </div>
    </div>
  );
}
