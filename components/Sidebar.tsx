"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/client";
import { Icon, type IconName } from "./Icon";

type Org = { org_id: string; name: string };
type MatterLink = { id: string; title: string };

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/matters", label: "Matters", icon: "folder" },
  { href: "/chat", label: "Chat", icon: "chat" },
  { href: "/vault", label: "Vault", icon: "vault" },
  { href: "/workflows", label: "Workflows", icon: "flow" },
];

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?"
  );
}

export function Sidebar({
  orgs,
  activeOrg,
  userName,
  demo,
  matters,
}: {
  orgs: Org[];
  activeOrg: string;
  userName: string;
  demo: boolean;
  matters: MatterLink[];
}) {
  const path = usePathname();
  const on = (href: string) => path === href || path.startsWith(href + "/");

  async function switchOrg(orgId: string) {
    await api("/api/org/switch", { body: { orgId } });
    window.location.href = "/matters";
  }

  async function logout() {
    await api("/api/auth/logout", { body: {} });
    window.location.href = "/login";
  }

  return (
    <aside className="sidebar">
      <Link href="/matters" className="brand">
        <span className="brand-mark">W</span>
        Whitlock
      </Link>

      {orgs.length > 1 ? (
        <select aria-label="Switch firm" value={activeOrg} onChange={(e) => switchOrg(e.target.value)}>
          {orgs.map((o) => (
            <option key={o.org_id} value={o.org_id}>
              {o.name}
            </option>
          ))}
        </select>
      ) : (
        <div className="side-row" style={{ cursor: "default", fontWeight: 500 }}>
          <Icon name="users" size={17} />
          <span className="label-text">{orgs.find((o) => o.org_id === activeOrg)?.name}</span>
        </div>
      )}

      <div className="side-label">Workspace</div>
      <nav className="nav">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={n.href === "/matters" ? (path === "/matters" ? "active" : "") : on(n.href) ? "active" : ""}>
            <Icon name={n.icon} size={17} />
            {n.label}
          </Link>
        ))}
      </nav>

      <div className="side-label">
        Matters
        <Link href="/matters#new" aria-label="New matter" title="New matter">
          <Icon name="plus" size={15} />
        </Link>
      </div>
      {matters.length ? (
        matters.map((m) => (
          <Link key={m.id} href={`/matters/${m.id}`} className={`side-row ${on(`/matters/${m.id}`) ? "active" : ""}`}>
            <Icon name="scale" size={17} />
            <span className="label-text">{m.title}</span>
          </Link>
        ))
      ) : (
        <div className="small muted" style={{ padding: "4px 10px" }}>
          Your cases will show up here.
        </div>
      )}

      <div className="sidebar-foot">
        {demo && (
          <div style={{ padding: "0 10px 8px" }}>
            <span className="badge yellow" title="Add ANTHROPIC_API_KEY to turn on real AI">
              Demo mode: no AI key
            </span>
          </div>
        )}
        <Link href="/settings" className={`side-row ${on("/settings") ? "active" : ""}`}>
          <Icon name="settings" size={17} />
          Settings
        </Link>
        <div className="side-row" style={{ cursor: "default" }}>
          <span className="avatar">{initials(userName)}</span>
          <span className="label-text">{userName}</span>
          <button className="btn ghost sm" onClick={logout} title="Sign out" aria-label="Sign out" style={{ height: 24, padding: "0 4px" }}>
            <Icon name="logout" size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
