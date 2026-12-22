"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell as BellIcon } from "lucide-react";
import { api, formatDate } from "@/lib/client";
import { Floating } from "./Floating";

type Note = { id: string; kind: string; title: string; body: string; link: string; read_at: string | null; created_at: string };

const REFRESH_MS = 60_000;
const MOST_SHOWN = 99;

/** News for this person: finished tasks, mentions, filings and dates. */
export function Bell({ unread: first }: { unread: number }) {
  const router = useRouter();
  const path = usePathname();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(first);
  const [notes, setNotes] = useState<Note[] | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ notifications: Note[]; unread: number }>("/api/notifications");
      setNotes(r.notifications);
      setUnread(r.unread);
    } catch {
      // The bell tries again on its own.
    }
  }, []);

  // Look again on every page, when the tab comes back, and once a minute while it is on screen.
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void load();
    };
    look();
    const timer = setInterval(look, REFRESH_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [load, path]);

  const read = async (body: { id?: string }) => {
    setNotes((all) => all?.map((n) => (!body.id || n.id === body.id ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n)) ?? null);
    setUnread((n) => (body.id ? Math.max(0, n - 1) : 0));
    await api("/api/notifications", { body }).catch(() => undefined);
    router.refresh();
  };

  return (
    <>
      <button
        ref={button}
        className="side-icon bell"
        onClick={() => setOpen((o) => !o)}
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        title="Notifications"
        data-testid="bell"
      >
        <BellIcon size={16} />
        {unread > 0 && <span className="bell-count" data-testid="bell-count">{unread > MOST_SHOWN ? `${MOST_SHOWN}+` : unread}</span>}
      </button>
      {open && (
        <Floating anchor={button} onClose={() => setOpen(false)} className="bell-panel">
          <div className="bell-head" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
            <b>Notifications</b>
            <span className="spacer" />
            {unread > 0 && (
              <button className="link" onClick={() => void read({})}>
                Mark all as read
              </button>
            )}
          </div>
          {notes?.length === 0 && <p className="muted bell-none">Nothing yet. You&apos;ll see finished tasks, mentions and new filings here.</p>}
          {notes === null && <p className="muted bell-none">Loading...</p>}
          {notes?.map((n) => (
            <Link
              key={n.id}
              href={n.link}
              className={`bell-row ${n.read_at ? "" : "unread"}`}
              onClick={() => {
                setOpen(false);
                if (!n.read_at) void read({ id: n.id });
              }}
            >
              <span className="bell-title">{n.title}</span>
              {n.body && <span className="bell-body">{n.body}</span>}
              <span className="bell-when">{formatDate(n.created_at)}</span>
            </Link>
          ))}
        </Floating>
      )}
    </>
  );
}
