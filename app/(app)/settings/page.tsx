import Link from "next/link";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { MODEL } from "@/lib/ai";
import { firmAiMode, firmAiView } from "@/lib/firm-ai";
import { FirmAiKey } from "@/components/FirmAiKey";
import { formatDate } from "@/lib/client";
import { getFirmSettings, listMembers, securitySettings } from "@/lib/orgs";
import { listInvites } from "@/lib/accounts";
import { SsoAdmin } from "@/components/SsoAdmin";
import { Billing } from "@/components/Billing";
import { billingView } from "@/lib/billing-view";
import { InviteForm, ResendInvite, SecurityForm, SignOutMember } from "@/components/MemberAdmin";
import { SourceSettings } from "@/components/SourceSettings";
import { caseLawConfigured } from "@/lib/courtlistener";
import { DeleteButton } from "@/components/forms";
import { LeftBehind, RemoveMember } from "@/components/Handover";
import { leftBehind, memberWork } from "@/lib/handover";
import { RenameFirm } from "@/components/RenameFirm";
import { initials } from "@/lib/initials";
import { usageByPerson, usageSummary } from "@/lib/usage";
import { closingInfo, listExports, retentionView } from "@/lib/data-controls";
import { CheckExport, CloseFirm, ExportPanel, RetentionForm } from "@/components/DataControls";
import { storageKind } from "@/lib/storage";
import { browserUploadsCheck } from "@/lib/health";
import { ConnectedAccounts } from "@/components/Connectors";
import { ConnectedApps } from "@/components/ConnectedApps";
import { FirmProfileForm } from "@/components/FirmProfile";
import { getProfile, SIDE_SUGGESTIONS } from "@/lib/firm-profile";
import { withOrg } from "@/lib/db";

export const metadata = { title: "Settings · Whitlock" };

const FULL = 100;
const ERROR_MAX = 300;
const MONTH_FORMAT: Intl.DateTimeFormatOptions = { month: "long", year: "numeric", timeZone: "UTC" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ connected?: string; connector_error?: string; billing?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireOrgPage();
  const admin = isAdmin(ctx.role);
  const members = await listMembers(ctx.org.id);
  const colleagues = members.map((m) => ({ id: m.user_id, name: m.name, email: m.email }));
  const work = new Map(admin ? await Promise.all(members.map(async (m) => [m.user_id, await memberWork(ctx.org.id, m.user_id)] as const)) : []);
  const left = admin ? await leftBehind(ctx.org.id) : [];
  const invites = admin ? await listInvites(ctx.org.id) : [];
  const security = admin ? await securitySettings(ctx.org.id) : null;
  const billing = admin ? await billingView(ctx.org.id, ctx.role === "owner", sp.billing === "done") : null;
  const sources = await getFirmSettings(ctx.org.id);
  const profile = await withOrg(ctx.org.id, (db) => getProfile(db));
  const usage = await usageSummary(ctx.org.id);
  const owner = ctx.role === "owner";
  const people = admin ? await usageByPerson(ctx.org.id) : [];
  const retention = admin ? await retentionView(ctx.org.id) : null;
  const exports = owner ? await listExports(ctx.org.id) : [];
  const closing = owner ? await closingInfo(ctx.org.id) : null;
  const browserUploads = admin ? await browserUploadsCheck() : null;
  const mode = await firmAiMode(ctx.org.id);
  const ownAi = await firmAiView(ctx.org.id);
  const percent = usage.limit > 0 ? Math.min(FULL, Math.round((usage.tokens / usage.limit) * FULL)) : 0;

  return (
    <div className="page narrow">
      <div className="topbar">
        <span className="spacer" />
        {admin && (
          <>
            <Link href="/settings/usage" className="btn secondary">
              AI use
            </Link>
            <Link href="/settings/audit" className="btn secondary">
              Audit log
            </Link>
          </>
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
        <h2>Firm profile</h2>
        <p className="small muted">Whitlock adds this to every AI request, so answers fit how your firm works.</p>
        <FirmProfileForm profile={profile} sides={SIDE_SUGGESTIONS} canEdit={admin} />
      </div>

      {billing && (
        <div className="card" id="billing">
          <h2>Billing</h2>
          <Billing view={billing} />
        </div>
      )}

      {admin && security && (
        <div className="card" id="security">
          <h2>Sign-in security</h2>
          <SecurityForm
            initial={{ requireMfa: security.require_mfa, sessionHours: security.session_hours, idleMinutes: security.idle_minutes }}
            adminHasTwoStep={ctx.mfaOk}
          />
        </div>
      )}

      {admin && (
        <div className="card" id="sso">
          <h2>Single sign-on</h2>
          <SsoAdmin isOwner={ctx.role === "owner"} owners={members.filter((m) => m.role === "owner").map((m) => ({ user_id: m.user_id, name: m.name, email: m.email }))} />
        </div>
      )}

      <div className="card" id="connections">
        <h2>Connected accounts</h2>
        <ConnectedAccounts notice={sp.connected ?? ""} problem={(sp.connector_error ?? "").slice(0, ERROR_MAX)} />
      </div>

      <div className="card" id="apps">
        <h2>Connected apps</h2>
        <ConnectedApps owner={owner} />
      </div>

      <div className="card">
        <h2>AI sources and features</h2>
        <SourceSettings
          initial={sources}
          canChange={admin}
          notReady={caseLawConfigured() ? [] : [{ key: "caselaw", text: "Not set up on this server yet. It needs a free CourtListener token (COURTLISTENER_TOKEN)." }]}
        />
      </div>

      <div className="card" id="members">
        <h2>Members</h2>
        <table className={admin ? "dtable space-bottom" : "dtable"}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Two-step</th>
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
                <td className="dim">{m.two_step ? "On" : "Off"}</td>
                <td className="dim">{formatDate(m.created_at)}</td>
                <td className="num">
                  {admin && m.user_id !== ctx.user.id && <SignOutMember userId={m.user_id} name={m.name} />}
                  {admin && m.role !== "owner" && m.user_id !== ctx.user.id && (
                    <RemoveMember who={{ id: m.user_id, name: m.name }} firm={ctx.org.name} work={work.get(m.user_id)!} people={colleagues.filter((p) => p.id !== m.user_id)} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {admin && <LeftBehind left={left} people={colleagues} />}
        {admin && invites.length > 0 && (
          <>
            <h3 className="sub-head">Pending invites</h3>
            <table className="dtable space-bottom" data-testid="pending-invites">
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div>{i.name || i.email}</div>
                      <div className="muted small">{i.email}</div>
                    </td>
                    <td>
                      <span className="pill">{i.role}</span>
                    </td>
                    <td className="dim">{new Date(i.expires_at) < new Date() ? "Expired" : `Until ${formatDate(i.expires_at)}`}</td>
                    <td className="num">
                      <ResendInvite email={i.email} name={i.name} role={i.role} />
                      <DeleteButton url={`/api/org/invites/${i.id}`} confirmText={`Cancel the invite for ${i.email}?`} label="Cancel" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        {admin && (
          <>
            <h3 className="sub-head">Invite a member</h3>
            <InviteForm />
          </>
        )}
      </div>

      <div className="card">
        <h2>AI</h2>
        {mode === "claude" ? (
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
        <div className="usage" data-testid="usage">
          <div className="usage-row">
            <span>
              AI use in {new Date(usage.month).toLocaleDateString("en-US", MONTH_FORMAT)}
            </span>
            <span className="dim">
              {usage.tokens.toLocaleString("en-US")} tokens · {usage.calls.toLocaleString("en-US")} {usage.calls === 1 ? "request" : "requests"}
              {usage.limit > 0 && !ownAi.own && <> · limit {usage.limit.toLocaleString("en-US")}</>}
            </span>
          </div>
          {usage.limit > 0 && !ownAi.own && (
            <div className="meter" aria-label={`${percent}% of this month's AI limit used`}>
              <span style={{ width: `${percent}%` }} className={percent >= FULL ? "full" : ""} />
            </div>
          )}
        </div>
        {ownAi.own && (
          <p className="small" data-testid="usage-own-key">
            Your firm&apos;s own Anthropic key is in use, so Anthropic bills your firm for this use directly. Whitlock&apos;s plan allowance does not apply.
          </p>
        )}
        {admin && <FirmAiKey initial={ownAi} canEdit={owner} />}
        {admin && people.length > 0 && (
          <>
            <h3 className="sub-head">Use by person this month</h3>
            <table className="dtable space-bottom" data-testid="usage-people">
              <thead>
                <tr>
                  <th>Person</th>
                  <th className="num">AI tokens</th>
                  <th className="num">Requests</th>
                  <th className="num">Uploads</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.user_id} data-testid="usage-person">
                    <td>
                      <div>{p.name}</div>
                      <div className="muted small">{p.email}</div>
                    </td>
                    <td className="num">{p.tokens.toLocaleString("en-US")}</td>
                    <td className="num">{p.calls.toLocaleString("en-US")}</td>
                    <td className="num">{p.uploads.toLocaleString("en-US")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <p className="muted small" style={{ marginBottom: 0 }}>
          Files are stored {storageKind() === "s3" ? "in cloud storage" : "on the server's disk"}.
        </p>
        {browserUploads === false && (
          <div className="alert warn" data-testid="cors-warning" style={{ marginTop: 10, marginBottom: 0 }}>
            Uploads from the browser are blocked. The storage bucket needs a CORS rule that allows <code>PUT</code> from this app&apos;s address. See &quot;Cloud file storage&quot; in OPERATIONS.md.
          </div>
        )}
      </div>

      {admin && retention && (
        <div className="card" id="data">
          <h2>Data</h2>
          <h3 className="sub-head">Retention</h3>
          <RetentionForm initial={JSON.parse(JSON.stringify(retention))} />
          {owner && (
            <>
              <h3 className="sub-head">Export everything</h3>
              <ExportPanel initial={JSON.parse(JSON.stringify(exports))} />
            </>
          )}
          <h3 className="sub-head">Check an export</h3>
          <CheckExport />
          {owner && (
            <>
              <h3 className="sub-head">Close the firm</h3>
              <CloseFirm firmName={ctx.org.name} deleteAfter={closing ? closing.deleteAfter.toISOString() : null} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
