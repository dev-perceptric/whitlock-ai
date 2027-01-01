import Link from "next/link";
import { ArrowRight, Building2, ChartNoAxesColumn, CloudDownload, CreditCard, Database, FileCheck2, Gauge, Hourglass, KeyRound, LogIn, Mail, Plug, ScrollText, ShieldCheck, Sparkles, ToggleRight, UserPlus, UserRound, UsersRound, CircleX, HardDrive, Blocks } from "lucide-react";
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
import { coverage, libraryNote } from "@/lib/case-library";
import { DeleteButton } from "@/components/forms";
import { LeftBehind, RemoveMember } from "@/components/Handover";
import { leftBehind, memberWork } from "@/lib/handover";
import { RenameFirm } from "@/components/RenameFirm";
import { initials } from "@/lib/initials";
import { usageSummary } from "@/lib/usage";
import { closingInfo, listExports, renewalPending, retentionView } from "@/lib/data-controls";
import { CheckExport, CloseFirm, ExportPanel, RetentionForm } from "@/components/DataControls";
import { storageKind } from "@/lib/storage";
import { browserUploadsCheck } from "@/lib/health";
import { ConnectedAccounts } from "@/components/Connectors";
import { ConnectedApps } from "@/components/ConnectedApps";
import { FirmProfileForm } from "@/components/FirmProfile";
import { getProfile, SIDE_SUGGESTIONS } from "@/lib/firm-profile";
import { withOrg } from "@/lib/db";
import { Meta, MetaItem } from "@/components/Meta";
import { Sections, type SectionTab } from "@/components/Sections";

export const metadata = { title: "Settings · Whitlock" };

const FULL = 100;
const ERROR_MAX = 300;
const ICON = 16;
const HEAD_ICON = 17;
const ROLE_NAME = { owner: "Owner", admin: "Admin", member: "Member" };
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
  const retention = admin ? await retentionView(ctx.org.id) : null;
  const exports = owner ? await listExports(ctx.org.id) : [];
  const closing = owner ? await closingInfo(ctx.org.id) : null;
  const planPending = owner && (await renewalPending(ctx.org.id));
  const cases = await coverage();
  const browserUploads = admin ? await browserUploadsCheck() : null;
  const mode = await firmAiMode(ctx.org.id);
  const ownAi = await firmAiView(ctx.org.id);
  const percent = usage.limit > 0 ? Math.min(FULL, Math.round((usage.tokens / usage.limit) * FULL)) : 0;

  const canBill = Boolean(billing?.enabled);
  const h = (Icon: typeof Plug, text: string) => (
    <h2>
      <Icon size={HEAD_ICON} aria-hidden /> {text}
    </h2>
  );

  const firm = (
    <>
      <div className="card">
        {h(Building2, "Firm profile")}
        {admin && <RenameFirm current={ctx.org.name} />}
        <p className="small muted space-top">Whitlock adds this to every AI request, so answers fit how your firm works.</p>
        <FirmProfileForm profile={profile} sides={SIDE_SUGGESTIONS} canEdit={admin} />
      </div>
    </>
  );

  const peopleTab = (
    <>
      {admin && (
        <div className="card">
          {h(UserPlus, "Invite someone")}
          <InviteForm />
        </div>
      )}
      <div className="card" id="members">
        <h2>
          <UsersRound size={HEAD_ICON} aria-hidden /> Members <span className="count">{members.length}</span>
        </h2>
        <table className="dtable">
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Two-step</th>
              <th>Joined</th>
              <th>
                <span className="sr-only">Actions</span>
              </th>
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
                  <span className="pill">{ROLE_NAME[m.role as keyof typeof ROLE_NAME] ?? m.role}</span>
                </td>
                <td className="dim">{m.two_step ? <span className="meta-item"><ShieldCheck size={14} aria-hidden /> On</span> : "Off"}</td>
                <td className="dim">{formatDate(m.created_at)}</td>
                <td className="row-icons">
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
      </div>
      {admin && invites.length > 0 && (
        <div className="card">
          <h2>
            <Mail size={HEAD_ICON} aria-hidden /> Waiting to join <span className="count">{invites.length}</span>
          </h2>
            <table className="dtable" data-testid="pending-invites">
              <tbody>
                {invites.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div>{i.name || i.email}</div>
                      <div className="muted small">{i.email}</div>
                    </td>
                    <td>
                      <span className="pill">{ROLE_NAME[i.role as keyof typeof ROLE_NAME] ?? i.role}</span>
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
        </div>
      )}
    </>
  );

  const connections = (
    <>
      <div className="card">
        {h(Plug, "Your accounts")}
        <ConnectedAccounts notice={sp.connected ?? ""} problem={(sp.connector_error ?? "").slice(0, ERROR_MAX)} />
      </div>
      <div className="card" id="apps">
        {h(Blocks, "More apps")}
        <ConnectedApps owner={owner} />
      </div>
    </>
  );

  const ai = (
    <>
      <div className="card">
        {h(Gauge, "AI use")}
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
        {!canBill && (
        <div className="usage" data-testid="usage">
          <div className="usage-row">
            <span>
              AI use in {new Date(usage.month).toLocaleDateString("en-US", MONTH_FORMAT)}
            </span>
            <span className="dim">
              {(usage.tokens + (ownAi.own ? usage.ownKeyTokens : 0)).toLocaleString("en-US")} tokens · {usage.calls.toLocaleString("en-US")} {usage.calls === 1 ? "request" : "requests"}
              {usage.limit > 0 && !ownAi.own && <> · limit {usage.limit.toLocaleString("en-US")}</>}
            </span>
          </div>
          {usage.limit > 0 && !ownAi.own && (
            <div className="meter" aria-label={`${percent}% of this month's AI limit used`}>
              <span style={{ width: `${percent}%` }} className={percent >= FULL ? "full" : ""} />
            </div>
          )}
        </div>
        )}
        {ownAi.own && !ownAi.broken && (
          <p className="small" data-testid="usage-own-key">
            Your firm&apos;s own Anthropic key is in use, so Anthropic bills your firm for this use directly. Whitlock&apos;s plan allowance does not apply.
          </p>
        )}
        {admin && (
          <Link href="/settings/usage" className="icon-link">
            See use by matter, person and kind of work <ArrowRight size={14} aria-hidden />
          </Link>
        )}
      </div>
      <div className="card">
        {h(ToggleRight, "Sources and features")}
        <SourceSettings
          initial={sources}
          canChange={admin}
          notReady={caseLawConfigured() || cases.length ? [] : [{ key: "caselaw", text: "Not set up on this server yet. It needs the case library or a CourtListener token (COURTLISTENER_TOKEN)." }]}
          notes={cases.length ? [{ key: "caselaw", text: libraryNote(cases) }] : []}
        />
      </div>
      {admin && (
        <div className="card">
          {h(KeyRound, "Your firm\u2019s own Anthropic key")}
          <FirmAiKey initial={ownAi} canEdit={owner} />
        </div>
      )}
    </>
  );

  const signIn = security && (
    <>
      <div className="card" id="security">
        {h(ShieldCheck, "Sign-in rules")}
        <SecurityForm
          initial={{ requireMfa: security.require_mfa, sessionHours: security.session_hours, idleMinutes: security.idle_minutes }}
          adminHasTwoStep={ctx.mfaOk}
        />
      </div>
      <div className="card" id="sso">
        {h(LogIn, "Single sign-on")}
        <SsoAdmin isOwner={ctx.role === "owner"} owners={members.filter((m) => m.role === "owner").map((m) => ({ user_id: m.user_id, name: m.name, email: m.email }))} />
      </div>
    </>
  );

  const data = retention && (
    <>
      <div className="card">
        {h(Hourglass, "Retention")}
        <RetentionForm initial={JSON.parse(JSON.stringify(retention))} />
      </div>
      {owner && (
        <div className="card">
          {h(CloudDownload, "Export everything")}
          <ExportPanel initial={JSON.parse(JSON.stringify(exports))} />
        </div>
      )}
      <div className="card">
        {h(FileCheck2, "Check an export")}
        <CheckExport />
      </div>
      {owner && (
        <div className="card">
          {h(CircleX, "Close the firm")}
          <CloseFirm firmName={ctx.org.name} deleteAfter={closing ? closing.deleteAfter.toISOString() : null} planPending={planPending} />
        </div>
      )}
      <Meta>
        <MetaItem icon={HardDrive} label="File storage">
          Files are stored {storageKind() === "s3" ? "in cloud storage" : "on the server's disk"}
        </MetaItem>
      </Meta>
        {browserUploads === false && (
          <div className="alert warn" data-testid="cors-warning" style={{ marginTop: 10, marginBottom: 0 }}>
            Uploads from the browser are blocked. The storage bucket needs a CORS rule that allows <code>PUT</code> from this app&apos;s address. See &quot;Cloud file storage&quot; in OPERATIONS.md.
          </div>
        )}
    </>
  );

  const tabs: SectionTab[] = [
    { id: "firm", label: "Firm", icon: <Building2 size={ICON} />, body: firm },
    { id: "people", label: "People", icon: <UsersRound size={ICON} />, body: peopleTab },
    ...(signIn ? [{ id: "sign-in", label: "Sign-in", icon: <ShieldCheck size={ICON} />, body: signIn }] : []),
    { id: "connections", label: "Connections", icon: <Plug size={ICON} />, body: connections },
    { id: "ai", label: "AI", icon: <Sparkles size={ICON} />, body: ai },
    ...(billing?.enabled
      ? [
          {
            id: "billing",
            label: "Billing",
            icon: <CreditCard size={ICON} />,
            body: (
              <div className="card">
                {h(CreditCard, "Plan and billing")}
                <Billing view={billing} />
              </div>
            ),
          },
        ]
      : []),
    ...(data ? [{ id: "data", label: "Data", icon: <Database size={ICON} />, body: data }] : []),
  ];
  const links = admin
    ? [
        { href: "/settings/usage", label: "AI use", icon: <ChartNoAxesColumn size={ICON} /> },
        { href: "/settings/audit", label: "Audit log", icon: <ScrollText size={ICON} /> },
      ]
    : [];

  return (
    <div className="page">
      <div className="title-row">
        <h1 className="title">Settings</h1>
      </div>
      <Meta className="page-meta">
        <MetaItem icon={Building2} label="Firm">
          {ctx.org.name}
        </MetaItem>
        <MetaItem icon={UserRound} label="Your role">
          {ROLE_NAME[ctx.role as keyof typeof ROLE_NAME] ?? ctx.role}
        </MetaItem>
      </Meta>
      <Sections label="Settings" tabs={tabs} links={links} />
    </div>
  );
}
