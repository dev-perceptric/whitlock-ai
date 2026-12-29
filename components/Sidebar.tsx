"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Archive,
  Briefcase,
  CalendarClock,
  Inbox,
  Check,
  ChevronsUpDown,
  History,
  Library,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeft,
  Plus,
  Search,
  Settings,
  UserRound,
  Table2,
  Workflow,
  X,
} from "lucide-react";
import { Logo, LogoMark } from "@/components/Logo";
import { api } from "@/lib/client";
import { initials } from "@/lib/initials";
import { Bell } from "./Bell";
import { CommandPalette } from "./CommandPalette";

type Org = { org_id: string; name: string };
type Recent = { id: string; title: string };

const NAV = [
  { href: "/matters", label: "Matters", icon: Briefcase },
  { href: "/workflows", label: "Workflows", icon: Workflow },
  { href: "/vault", label: "Vaults", icon: Archive },
  { href: "/review", label: "Review tables", icon: Table2 },
  { href: "/dates", label: "Key dates", icon: CalendarClock },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/library", label: "Library", icon: Library },
  { href: "/history", label: "History", icon: History },
];

/** Narrower than this, the sidebar is a bar at the top with a menu button. Same width as in globals.css. */
const PHONE = "(max-width: 900px)";

export function Sidebar({
  orgs,
  activeOrg,
  userName,
  userEmail,
  demo,
  recents,
  badges = {},
  unread = 0,
}: {
  /** Counts shown next to nav items, by href. */
  badges?: Record<string, number>;
  /** Unread notifications, for the bell. */
  unread?: number;
  orgs: Org[];
  activeOrg: string;
  userName: string;
  userEmail: string;
  demo: boolean;
  recents: Recent[];
}) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const firm = orgs.find((o) => o.org_id === activeOrg)?.name ?? "";

  useEffect(() => {
    setCollapsed(localStorage.getItem("wl-collapsed") === "1");
  }, []);

  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const apply = () => document.querySelector(".shell")?.classList.toggle("collapsed", collapsed && !phone.matches);
    apply();
    phone.addEventListener("change", apply);
    return () => phone.removeEventListener("change", apply);
  }, [collapsed]);

  // On a phone, picking a page puts the menu away.
  useEffect(() => setNavOpen(false), [path]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    }
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  function toggle() {
    localStorage.setItem("wl-collapsed", collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  }

  async function switchOrg(orgId: string) {
    if (orgId === activeOrg) return setMenu(false);
    await api("/api/org/switch", { body: { orgId } });
    window.location.href = "/chat";
  }

  async function logout() {
    await api("/api/auth/logout", { body: {} });
    window.location.href = "/login";
  }

  const active = (href: string) => path === href || path.startsWith(href + "/");

  return (
    <aside className={`sidebar ${navOpen ? "nav-open" : ""}`}>
      <div className="side-top">
        <Link href="/chat" className="side-brand" aria-label="Whitlock">
          <Logo />
          <LogoMark />
        </Link>
        <Bell unread={unread} />
        <button className="side-icon hide-collapsed" onClick={() => setPalette(true)} aria-label="Search" title="Search (⌘K)">
          <Search size={16} />
        </button>
        <button className="side-icon side-menu" onClick={() => setNavOpen(!navOpen)} aria-label={navOpen ? "Close menu" : "Open menu"} aria-expanded={navOpen} data-testid="nav-menu">
          {navOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        <button className="side-icon side-toggle" onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title="Toggle sidebar">
          <PanelLeft size={16} />
        </button>
      </div>

      <div className="side-scroll">
        <Link href="/chat" className={`side-item ${path === "/chat" ? "active" : ""}`} title="New thread">
          <span className="side-plus">
            <Plus size={14} />
          </span>
          <span>New thread</span>
        </Link>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={`side-item ${active(n.href) ? "active" : ""}`} title={n.label}>
            <n.icon size={17} />
            <span>{n.label}</span>
            {(badges[n.href] ?? 0) > 0 && (
              <span className="side-badge" data-testid={`badge-${n.href.slice(1)}`} aria-label={`${badges[n.href]} waiting for you`}>
                {badges[n.href]}
              </span>
            )}
          </Link>
        ))}

        {recents.length > 0 && (
          <>
            <div className="side-label">Recents</div>
            {recents.map((r) => (
              <Link key={r.id} href={`/chat/${r.id}`} className={`side-recent ${path === `/chat/${r.id}` ? "active" : ""}`} title={r.title}>
                <MessageSquare size={14} />
                <span>{r.title}</span>
              </Link>
            ))}
          </>
        )}
      </div>

      {demo && <div className="demo-pill">Demo mode · no AI key</div>}
      <div className="side-foot" ref={menuRef}>
        {menu && (
          <div className="menu" style={{ bottom: "calc(100% - 4px)", left: 10, right: collapsed ? "auto" : 10 }}>
            <div className="menu-label">{userEmail}</div>
            {orgs.length > 1 && <div className="menu-sep" />}
            {orgs.length > 1 && <div className="menu-label">Firms</div>}
            {orgs.length > 1 && orgs.map((o) => (
              <button key={o.org_id} className="menu-item" onClick={() => switchOrg(o.org_id)}>
                <span className="avatar light" style={{ width: 22, height: 22, fontSize: 10, borderRadius: 5 }}>
                  {initials(o.name)}
                </span>
                <span className="ellipsis">{o.name}</span>
                {o.org_id === activeOrg && <Check size={15} className="check" />}
              </button>
            ))}
            <div className="menu-sep" />
            <Link href="/account" className="menu-item" onClick={() => setMenu(false)}>
              <UserRound size={16} /> Account
            </Link>
            <Link href="/settings" className="menu-item" onClick={() => setMenu(false)}>
              <Settings size={16} /> Settings
            </Link>
            <button className="menu-item" onClick={logout}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        )}
        <button className="side-user" onClick={() => setMenu((m) => !m)} aria-label="Account menu">
          <span className="avatar">{initials(userName)}</span>
          <span className="who">
            <div>{userName}</div>
            <div className="firm">{firm}</div>
          </span>
          <ChevronsUpDown size={15} className="hide-collapsed" style={{ color: "var(--side-muted)" }} />
        </button>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </aside>
  );
}
