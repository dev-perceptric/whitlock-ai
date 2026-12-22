import { MatterSide } from "@/components/FirmProfile";
import { SIDE_SUGGESTIONS } from "@/lib/firm-profile";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archive, ArrowLeft, MessageSquare, ShieldAlert, Table2, Users, Workflow } from "lucide-react";
import { isAdmin, requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { isWalled, logWallBlock } from "@/lib/access";
import { canLead, getMatter, matterTeam, matterWalls, matterWork } from "@/lib/matters";
import { ExportPanel } from "@/components/DataControls";
import { listExports } from "@/lib/data-controls";
import { NewVault } from "@/components/NewVault";
import { HoldButton, MatterStatusButton, TeamEditor, WallEditor } from "@/components/Matters";
import { NewSpace } from "@/components/Spaces";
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
const VISIBILITY_LABEL: Record<string, string> = { firm: "Firm", private: "Private", matter: "Matter team" };

export default async function MatterPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrgPage();
  const { id } = await params;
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

  return (
    <div className="page">
      <div className="topbar wrap">
        <Link href="/matters" className="btn ghost">
          <ArrowLeft size={15} /> Matters
        </Link>
        <span className="spacer" />
        {admin && <HoldButton matterId={matter.id} hold={matter.hold} />}
        {lead && <MatterStatusButton matterId={matter.id} status={matter.status} />}
        {open && !data.injury.exists && (lead || team.some((t) => t.user_id === ctx.user.id)) && (
          <AddInjuryCase matterId={matter.id} vaults={work.vaults.map((v) => ({ id: v.id, name: v.name }))} />
        )}
        {open && <NewVault matterId={matter.id} />}
      </div>
      <div className="title-row">
        <h1 className="title">{matter.name}</h1>
      </div>
      <div className="matter-head lede">
        <span className={`pill ${open ? "green" : ""}`}>{open ? "Open" : "Closed"}</span>
        <span className="matter-meta">
          {[matter.number, matter.client, `opened ${matter.opened_at.toLocaleDateString("en-US", DATE)}`].filter(Boolean).join(" · ")}
          {matter.closed_at && ` · closed ${matter.closed_at.toLocaleDateString("en-US", DATE)}`}
        </span>
      </div>
      <div>
        <MatterSide matterId={matter.id} side={matter.client_side} sides={SIDE_SUGGESTIONS} canEdit={lead && open} />
      </div>
      {matter.hold && (
        <div className="alert error" data-testid="hold-notice">
          Legal hold{matter.hold_at && ` since ${matter.hold_at.toLocaleDateString("en-US", DATE)}`}
          {matter.hold_reason && `: ${matter.hold_reason}`}. Nothing in this matter can be deleted, by people or by retention rules.
        </div>
      )}
      {!open && <div className="alert warn">This matter is closed. Its Vaults are read-only.</div>}

      {data.injury.view && <InjuryCaseCard {...JSON.parse(JSON.stringify(data.injury.view))} note={readingNote} letter={data.letter} vaults={work.vaults.map((v) => ({ id: v.id, name: v.name }))} />}

      {data.dates.length > 0 && (
        <div className="card" data-testid="coming-up">
          <div className="card-head">
            <h2>Coming up</h2>
            <Link href="/dates" className="small">
              All key dates
            </Link>
          </div>
          <DatesList dates={data.dates} />
        </div>
      )}

      <div className="card">
        <h2>Vaults</h2>
        {work.vaults.length === 0 ? (
          <div className="muted small">No Vaults filed under this matter yet.</div>
        ) : (
          <table className="dtable">
            <tbody>
              {work.vaults.map((v) => (
                <tr key={v.id}>
                  <td>
                    <Link href={`/vault/${v.id}`} className="name">
                      <Archive size={16} style={{ color: "var(--muted)" }} />
                      <span>{v.name}</span>
                    </Link>
                  </td>
                  <td className="dim">{VISIBILITY_LABEL[v.visibility] ?? v.visibility}</td>
                  <td className="num dim">
                    {v.docs} {v.docs === 1 ? "file" : "files"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {(data.dockets.length > 0 || (open && caseLawConfigured())) && (
        <Dockets
          matterId={matter.id}
          dockets={JSON.parse(JSON.stringify(data.dockets))}
          vaults={work.vaults.map((v) => ({ id: v.id, name: v.name }))}
          canLink={open && caseLawConfigured()}
        />
      )}

      {(data.dmsLinks.length > 0 || (open && (isConfigured("imanage") || isConfigured("netdocuments")))) && (
        <DmsWorkspaces
          matterId={matter.id}
          links={JSON.parse(JSON.stringify(data.dmsLinks))}
          accounts={data.dmsAccounts}
          vaults={work.vaults.map((v) => ({ id: v.id, name: v.name }))}
          canLink={open}
          defaultSearch={matter.number}
        />
      )}

      <div className="card" data-testid="spaces">
        <div className="card-head">
          <h2>Spaces</h2>
          {open && <NewSpace matterId={matter.id} />}
        </div>
        {spaces.length === 0 && <div className="muted small">No Spaces yet. A Space shares chosen files, threads and drafts with clients or outside counsel.</div>}
        {spaces.map((s) => (
          <Link key={s.id} href={`/spaces/${s.id}`} className="name matter-line">
            <Users size={15} />
            <span className="ellipsis">{s.name}</span>
            <span className="dim small">
              {s.items} shared · {s.guests} {s.guests === 1 ? "guest" : "guests"}
            </span>
          </Link>
        ))}
      </div>

      <div className="grid-2">
        <div className="card">
          <h2>Threads</h2>
          {work.threads.length === 0 && <div className="muted small">No threads yet. Threads started from this matter&apos;s Vaults show here.</div>}
          {work.threads.map((t) => (
            <Link key={t.id} href={`/chat/${t.id}`} className="name matter-line">
              <MessageSquare size={15} />
              <span className="ellipsis">{t.title}</span>
              {!t.mine && <span className="pill">Shared</span>}
            </Link>
          ))}
        </div>
        <div className="card">
          <h2>Review tables</h2>
          {work.tables.length === 0 && <div className="muted small">No review tables yet.</div>}
          {work.tables.map((t) => (
            <Link key={t.id} href={`/vault/${t.vault_id}/review/${t.id}`} className="name matter-line">
              <Table2 size={15} />
              <span className="ellipsis">{t.name}</span>
              <span className="dim small">{t.vault}</span>
            </Link>
          ))}
        </div>
        <div className="card">
          <h2>Your workflow runs</h2>
          {work.runs.length === 0 && <div className="muted small">No runs yet. Pick this matter when you run a workflow.</div>}
          {work.runs.map((r) => (
            <Link key={r.id} href={`/workflows/runs/${r.id}`} className="name matter-line">
              <Workflow size={15} />
              <span className="ellipsis">{r.workflow}</span>
              <span className="pill">{r.status}</span>
            </Link>
          ))}
        </div>
        <div className="card">
          <h2>Team</h2>
          <TeamEditor matterId={matter.id} team={team} people={people} canEdit={lead && open} />
        </div>
      </div>

      {lead && (
        <div className="card" id="export">
          <h2>Export</h2>
          <ExportPanel initial={JSON.parse(JSON.stringify(exports))} api={`/api/matters/${matter.id}/exports`} matter />
        </div>
      )}

      {admin && (
        <div className="card">
          <h2>
            <ShieldAlert size={16} /> Ethical wall
          </h2>
          <div className="wall-note">
            People behind the wall cannot see anything filed under this matter: its Vaults, files, threads, review tables and runs. Admins are not exempt. Each blocked try is written to the audit log.
          </div>
          <WallEditor matterId={matter.id} walls={walls} people={everyone} />
        </div>
      )}
    </div>
  );
}
