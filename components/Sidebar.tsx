"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/client";
import { Icon, type IconName } from "./Icon";

type Org = { org_id: string; name: string };

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/matters", label: "Matters", icon: "briefcase" },
  { href: "/chat", label: "Chat", icon: "chat" },
  { href: "/vault", label: "Vault", icon: "vault" },
  { href: "/workflows", label: "Workflows", icon: "flow" },
  { href: "/settings", label: "Settings", icon: "settings" },
];

export function Sidebar({ orgs, activeOrg, userName, demo }: { orgs: Org[]; activeOrg: string; userName: string; demo: boolean }) {
  const path = usePathname();

  async function switchOrg(orgId: string) {
    await api("/api/org/switch", { body: { orgId } });
    window.location.href = "/chat";
  }

  async function logout() {
    await api("/api/auth/logout", { body: {} });
    window.location.href = "/login";
  }

  return (
    <aside className="sidebar">
      <Link href="/chat" className="brand">
        Whitlock
      </Link>
      <div>
        <label htmlFor="org-switch" className="small muted" style={{ padding: "0 8px" }}>
          Firm
        </label>
        {orgs.length > 1 ? (
          <select id="org-switch" value={activeOrg} onChange={(e) => switchOrg(e.target.value)}>
            {orgs.map((o) => (
              <option key={o.org_id} value={o.org_id}>
                {o.name}
              </option>
            ))}
          </select>
        ) : (
          <div style={{ padding: "2px 8px", fontWeight: 500 }}>{orgs.find((o) => o.org_id === activeOrg)?.name}</div>
        )}
      </div>
      <nav className="nav">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={path === n.href || path.startsWith(n.href + "/") ? "active" : ""}>
            <Icon name={n.icon} />
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="sidebar-foot">
        {demo && <span className="badge amber">Demo mode: no AI key</span>}
        <span>{userName}</span>
        <button className="btn ghost sm" style={{ alignSelf: "flex-start", padding: "4px 0" }} onClick={logout}>
          Sign out
        </button>
      </div>
    </aside>
  );
}
