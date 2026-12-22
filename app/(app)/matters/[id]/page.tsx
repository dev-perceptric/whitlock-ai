import Link from "next/link";
import { notFound } from "next/navigation";
import { Building2, CalendarClock, CalendarDays, Hash, HeartPulse, Layers, MoreHorizontal, PackageOpen, Plus, ShieldAlert, UsersRound } from "lucide-react";
import { MatterSide } from "@/components/FirmProfile";
import { SIDE_SUGGESTIONS } from "@/lib/firm-profile";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { isWalled, logWallBlock } from "@/lib/access";
import { canLead, getMatter, matterTeam, matterWalls, matterWork } from "@/lib/matters";
import { ExportPanel } from "@/components/DataControls";
import { listExports } from "@/lib/data-controls";
import { NewVault } from "@/components/NewVault";
import { HoldButton, MatterStatusButton, TeamEditor, WallEditor } from "@/components/Matters";
import { Crumbs } from "@/components/Crumbs";
import { EmptyState } from "@/components/EmptyState";
import { MatterWork, type WorkDetail, type WorkItem } from "@/components/MatterWork";
import { Meta, MetaItem } from "@/components/Meta";
import { NewSpace } from "@/components/Spaces";
import { ToolMenu } from "@/components/ToolMenu";
import { listSpaces } from "@/lib/spaces";
import { upcomingDates } from "@/lib/contract-terms";
import { DatesList } from "@/components/ContractTracking";
import { Dockets } from "@/components/Dockets";
import { docketsFor } from "@/lib/dockets";
import { caseLawConfigured } from "@/lib/courtlistener";
import { DmsWorkspaces } from "@/components/DmsWorkspaces";
import { dmsConnections, dmsLinksFor } from "@/lib/dms";
import { isConfigured } from "@/lib/connectors";
import { AddInjuryCase, InjuryCaseCard } from "@/components/InjuryCase";
import { vaultReadingNote } from "@/lib/facts";
import { demandProgress } from "@/lib/demand";
import { injuryView } from "@/lib/injury";

const COMING_UP_DAYS = 120;

export const metadata = { title: "Matter · Whitlock" };

const DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };
const WHO_SEES: Record<string, WorkDetail> = {
  firm: { icon: "firm", label: "Who can see it", text: "Firm" },
  private: { icon: "private", label: "Who can see it", text: "Private" },
  matter: { icon: "team", label: "Who can see it", text: "Matter team" },
};
const VIEWS = {
  case: { label: "Case", icon: HeartPulse },
  work: { label: "Work", icon: Layers },
  team: { label: "Team and access", icon: UsersRound },
};
type View = keyof typeof VIEWS;
const viewNamed = (name?: string) => (Object.keys(VIEWS) as View[]).find((v) => v === name);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default async function MatterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string; tab?: string }> }) {
  const ctx = await requireOrgPage();
  const { id } = await params;
  const sp = await searchParams;
  const admin = isAdmin(ctx.role);
  const data = await withOrg(ctx.org.id, async (db) => {
    const matter = await getMatter(db, id);
    if (!matter) return null;
    if (await isWalled(db, ctx.user.id, matter.id)) {
      await logWallBlock(db, ctx.user.id, matter.name, { matterId: matter.id });
      return null;
    }
    const people = await db.query<{ id: string; name: string; email: string }>(
      `SELECT u.id, u.name, u.email FROM memberships ms JOIN users u ON u.id = ms.user_id
        WHERE ms.org_id = $1 AND NOT EXISTS (SELECT 1 FROM walls w WHERE w.matter_id = $2 AND w.user_id = u.id)
        ORDER BY u.name`,
      [ctx.org.id, matter.id],
    );
    const everyone = await db.query<{ id: string; name: string; email: string }>(
      "SELECT u.id, u.name, u.email FROM memberships ms JOIN users u ON u.id = ms.user_id WHERE ms.org_id = $1 AND u.id <> $2 ORDER BY u.name",
      [ctx.org.id, ctx.user.id],
    );
    const injury = await injuryView(db, ctx.user.id, matter.id);
    return {
      matter,
      lead: await canLead(db, ctx.user.id, ctx.role, matter.id),
      team: await matterTeam(db, matter.id),
      walls: admin ? await matterWalls(db, matter.id) : [],
      work: await matterWork(db, ctx.user.id, matter.id),
      spaces: await listSpaces(db, matter.id),
      dockets: await docketsFor(db, matter.id),
      dmsLinks: await dmsLinksFor(db, matter.id),
      dmsAccounts: await dmsConnections(db, ctx.user.id),
      injury,
      letter: injury.view ? await demandProgress(db, matter.id) : null,
      dates: (await upcomingDates(db, ctx.user.id, { matterId: matter.id, days: COMING_UP_DAYS })).filter((d) => !d.done),
      people: people.rows,
      everyone: everyone.rows,
    };
  });
  if (!data) notFound();
  const { matter, lead, team, walls, work, spaces, people, everyone } = data;
  const exports = lead ? await listExports(ctx.org.id, { matterId: matter.id, userId: ctx.user.id }) : [];
  const open = matter.status === "open";
  const records = data.injury.view?.canEdit ? data.injury.view.records : null;
  const readingNote = records && records.unread > 0 && !records.running ? await vaultReadingNote(ctx.org.id, records.vaultId) : "";

  const vaults = work.vaults.map((v) => ({ id: v.id, name: v.name }));
  const items: WorkItem[] = [
    ...work.vaults.map((v): WorkItem => ({ kind: "vault", id: v.id, href: `/vault/${v.id}`, name: v.name, details: [{ icon: "files", label: "Files", text: count(v.docs, "file") }, ...(WHO_SEES[v.visibility] ? [WHO_SEES[v.visibility]] : [])] })),
    ...spaces.map((s): WorkItem => ({ kind: "space", id: s.id, href: `/spaces/${s.id}`, name: s.name, details: [{ icon: "files", label: "Shared", text: `${s.items} shared` }, { icon: "guests", label: "Guests", text: count(s.guests, "guest") }] })),
    ...work.tables.map((t): WorkItem => ({ kind: "table", id: t.id, href: `/vault/${t.vault_id}/review/${t.id}`, name: t.name, details: [{ icon: "vault", label: "Vault", text: t.vault }] })),
    ...work.threads.map((t): WorkItem => ({ kind: "thread", id: t.id, href: `/chat/${t.id}`, name: t.title, details: t.mine ? [] : [{ icon: "team", label: "Whose", text: "Shared" }] })),
    ...work.runs.map((r): WorkItem => ({ kind: "run", id: r.id, href: `/workflows/runs/${r.id}`, name: r.workflow, details: [{ label: "Status", text: r.status.charAt(0).toUpperCase() + r.status.slice(1) }] })),
  ];
  const injury = data.injury.view;
  const canAddInjury = open && !data.injury.exists && (lead || team.some((t) => t.user_id === ctx.user.id));
  // A reminder about records opens one of the case's own tabs, so it opens the case too.
  const asked = sp.tab ? "case" : viewNamed(sp.view);
  const view: View = asked && (asked !== "case" || injury) ? asked : injury ? "case" : "work";
  const showDockets = data.dockets.length > 0 || (open && caseLawConfigured());
  const showDms = data.dmsLinks.length > 0 || (open && (isConfigured("imanage") || isConfigured("netdocuments")));
  const blank = view === "work" && items.length === 0;
  const comingUp = data.dates.length > 0 && (
    <div className="card" data-testid="coming-up">
      <div className="card-head">
        <h2>
          <CalendarClock size={19} /> Coming up
        </h2>
        <Link href="/dates" className="small">
          All key dates
        </Link>
      </div>
      <DatesList dates={data.dates} />
    </div>
  );

  return (
    <div className="page">
      <div className="topbar wrap">
        <Crumbs path={[{ href: "/matters", label: "Matters" }]} />
        <span className="spacer" />
        {open && !blank && (
          <ToolMenu main label="New" icon={<Plus size={16} />} testId="matter-new">
            <NewVault matterId={matter.id} />
            <NewSpace matterId={matter.id} />
          </ToolMenu>
        )}
        {(admin || lead || canAddInjury) && (
          <ToolMenu iconOnly label="More" icon={<MoreHorizontal size={18} />} testId="matter-more">
            {canAddInjury && <AddInjuryCase matterId={matter.id} vaults={vaults} />}
            {admin && <HoldButton matterId={matter.id} hold={matter.hold} />}
            {lead && <MatterStatusButton matterId={matter.id} status={matter.status} />}
          </ToolMenu>
        )}
      </div>
      <div className="title-row">
        <h1 className="title">{matter.name}</h1>
      </div>
      <Meta className="page-meta">
        <span className={`pill ${open ? "green" : ""}`}>{open ? "Open" : "Closed"}</span>
        {matter.number && (
          <MetaItem icon={Hash} label="Matter number">
            {matter.number}
          </MetaItem>
        )}
        {matter.client && (
          <MetaItem icon={Building2} label="Client">
            {matter.client}
          </MetaItem>
        )}
        <MetaItem icon={CalendarDays} label="Dates">
          Opened {matter.opened_at.toLocaleDateString("en-US", DATE)}
          {matter.closed_at && `, closed ${matter.closed_at.toLocaleDateString("en-US", DATE)}`}
        </MetaItem>
        <MatterSide matterId={matter.id} side={matter.client_side} sides={SIDE_SUGGESTIONS} canEdit={lead && open} />
      </Meta>
      {matter.hold && (
        <div className="alert error" data-testid="hold-notice">
          Legal hold{matter.hold_at && ` since ${matter.hold_at.toLocaleDateString("en-US", DATE)}`}
          {matter.hold_reason && `: ${matter.hold_reason}`}. Nothing in this matter can be deleted, by people or by retention rules.
        </div>
      )}
      {!open && <div className="alert warn">This matter is closed. Its Vaults are read-only.</div>}

      <nav className="tabs" aria-label="In this matter">
        {(Object.keys(VIEWS) as View[])
          .filter((v) => v !== "case" || injury)
          .map((v) => {
            const Icon = VIEWS[v].icon;
            const n = { case: 0, work: items.length, team: team.length }[v];
            return (
              <Link key={v} href={`/matters/${matter.id}?view=${v}`} className={view === v ? "on" : ""} aria-current={view === v ? "page" : undefined} data-testid={`matter-${v}`}>
                <Icon size={15} /> {VIEWS[v].label} {n > 0 && <span className="n">{n}</span>}
              </Link>
            );
          })}
      </nav>

      {view === "case" && injury && (
        <>
          <InjuryCaseCard {...JSON.parse(JSON.stringify(injury))} note={readingNote} letter={data.letter} vaults={vaults} />
          {comingUp}
        </>
      )}

      {view === "work" && (
        <>
          {blank ? (
            <EmptyState figure="gavel" title="Nothing filed here yet" action={open && <NewVault matterId={matter.id} />}>
              Start with a Vault for this matter&apos;s files. Threads, review tables and workflow runs about them show up here too.
            </EmptyState>
          ) : (
            <MatterWork items={items} />
          )}
          {!injury && comingUp}
          {showDockets && <Dockets matterId={matter.id} dockets={JSON.parse(JSON.stringify(data.dockets))} vaults={vaults} canLink={open && caseLawConfigured()} />}
          {showDms && <DmsWorkspaces matterId={matter.id} links={JSON.parse(JSON.stringify(data.dmsLinks))} accounts={data.dmsAccounts} vaults={vaults} canLink={open} defaultSearch={matter.number} />}
        </>
      )}

      {view === "team" && (
        <>
          <div className="card">
            <h2>
              <UsersRound size={19} /> Team
            </h2>
            <TeamEditor matterId={matter.id} team={team} people={people} canEdit={lead && open} />
          </div>
          {admin && (
            <div className="card">
              <h2>
                <ShieldAlert size={19} /> Ethical wall
              </h2>
              <p className="small muted">
                People behind the wall can&apos;t see anything filed under this matter: its Vaults, files, threads, review tables and runs. That goes for admins too. Each blocked try is written to the audit log.
              </p>
              <WallEditor matterId={matter.id} walls={walls} people={everyone} />
            </div>
          )}
          {lead && (
            <div className="card" id="export">
              <h2>
                <PackageOpen size={19} /> Export
              </h2>
              <ExportPanel initial={JSON.parse(JSON.stringify(exports))} api={`/api/matters/${matter.id}/exports`} matter />
            </div>
          )}
        </>
      )}
    </div>
  );
}
