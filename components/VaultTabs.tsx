import Link from "next/link";
import { CalendarClock, Files, ListTree, Table2 } from "lucide-react";
import type { VaultCounts } from "@/lib/vaults";

export type VaultTab = "files" | "tables" | "facts" | "dates";

/** Everything a Vault holds, one tab each. */
export function VaultTabs({ vaultId, on, counts }: { vaultId: string; on: VaultTab; counts: VaultCounts }) {
  const tabs = [
    { key: "files", label: "Files", icon: Files, href: `/vault/${vaultId}`, n: counts.files },
    { key: "tables", label: "Review tables", icon: Table2, href: `/vault/${vaultId}?view=tables`, n: counts.tables },
    { key: "facts", label: "Facts", icon: ListTree, href: `/vault/${vaultId}/facts`, n: counts.facts },
    ...(counts.tracked || counts.dates > 0 || on === "dates" ? [{ key: "dates", label: "Key dates", icon: CalendarClock, href: `/vault/${vaultId}/terms`, n: counts.dates }] : []),
  ];
  return (
    <nav className="tabs" aria-label="In this Vault">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} className={on === t.key ? "on" : ""} aria-current={on === t.key ? "page" : undefined} data-testid={`vault-${t.key}`}>
          <t.icon size={15} /> {t.label} {t.n > 0 && <span className="n">{t.n.toLocaleString("en-US")}</span>}
        </Link>
      ))}
    </nav>
  );
}
