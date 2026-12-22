import { Fragment } from "react";
import { BookOpen, CalendarClock, Download, FileText, FolderClosed, Gavel, HeartPulse, MessageSquare, PenLine, Plug, Settings, Shapes, Table2, UserRound, Workflow, type LucideIcon } from "lucide-react";
import { ACTIVITY_AREAS, activityArea, byDay, plainAction, plainTarget, type ActivityArea } from "@/lib/activity";

const ICONS: Record<ActivityArea, LucideIcon> = {
  file: FileText,
  chat: MessageSquare,
  draft: PenLine,
  review: Table2,
  workflow: Workflow,
  playbook: BookOpen,
  matter: Gavel,
  injury: HeartPulse,
  vault: FolderClosed,
  people: UserRound,
  settings: Settings,
  dates: CalendarClock,
  apps: Plug,
  export: Download,
  other: Shapes,
};
const TIME: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit", timeZone: "UTC" };

type Event = { id: string; created_at: Date; actor: string; action: string; target: string };

/** What happened, newest first, under one heading per day. */
export function ActivityTable({ events, who = false, testId }: { events: Event[]; who?: boolean; testId: string }) {
  const columns = who ? 4 : 3;
  return (
    <table className="dtable activity" data-testid={testId}>
      <thead className="sr-only">
        <tr>
          <th>Time</th>
          <th>What happened</th>
          <th>Where</th>
          {who && <th>Who</th>}
        </tr>
      </thead>
      <tbody>
        {byDay(events).map((d) => (
          <Fragment key={d.items[0].id}>
            <tr className="day-row">
              <th colSpan={columns} scope="colgroup">
                {d.label}
              </th>
            </tr>
            {d.items.map((e) => {
              const area = activityArea(e.action);
              const Icon = ICONS[area];
              return (
                <tr key={e.id}>
                  <td className="dim nowrap">{e.created_at.toLocaleTimeString("en-US", TIME)}</td>
                  <td title={`${ACTIVITY_AREAS[area]} · ${e.action}`}>
                    <span className="name">
                      <Icon size={15} aria-hidden /> {plainAction(e.action)}
                    </span>
                  </td>
                  <td className="dim audit-target" title={plainTarget(e.target)}>
                    {plainTarget(e.target)}
                  </td>
                  {who && <td className="dim">{e.actor}</td>}
                </tr>
              );
            })}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
