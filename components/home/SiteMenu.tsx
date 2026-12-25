"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PAGE_ICON } from "@/components/demo/icons";
import { Drawing } from "@/components/Drawing";
import type { FigureName } from "@/lib/hairline/figures";
import { INDUSTRIES_PATH, INDUSTRY_ITEMS, industryPath } from "@/lib/industries";
import { PLATFORM_ITEMS, platformPath } from "@/lib/platform";
import { AREA_ITEMS, areaPath, AREAS_PATH, type AreaSlug } from "@/lib/practice-areas";
import { TEAM_ITEMS, teamPath } from "@/lib/teams";
import { casePath, USE_ITEMS, USES_PATH } from "@/lib/use-cases";

type Name = "Features" | "Practice areas" | "Use cases" | "Solutions" | "Menu";
type Entry = { href: string; name: string; line: string; icon: LucideIcon; figure?: FigureName };

const cases = (area: AreaSlug): Entry[] => USE_ITEMS.filter((u) => u.area === area).map((u) => ({ href: casePath(u.slug), name: u.name, line: u.line, icon: PAGE_ICON[u.slug] }));

const teams: Entry[] = TEAM_ITEMS.map((t) => ({ href: teamPath(t.slug), name: t.name, line: t.line, icon: PAGE_ICON[t.slug] }));
const industries: Entry[] = INDUSTRY_ITEMS.map((i) => ({ href: industryPath(i.slug), name: i.name, line: i.line, icon: PAGE_ICON[i.slug] }));

const MENUS: { name: Exclude<Name, "Menu">; all: { href: string; name: string }; items: Entry[]; /** Columns with headings, for the longer menus. */ columns?: { name: string; items: Entry[]; wide?: boolean }[][] }[] = [
  {
    name: "Features",
    all: { href: "/platform", name: "View all features" },
    items: PLATFORM_ITEMS.map((i) => ({ href: platformPath(i.slug), name: i.name, line: i.line, icon: PAGE_ICON[i.slug], figure: i.figure })),
  },
  {
    name: "Practice areas",
    all: { href: AREAS_PATH, name: "View all practice areas" },
    items: AREA_ITEMS.map((a) => ({ href: areaPath(a.slug), name: a.name, line: a.line, icon: PAGE_ICON[a.slug], figure: a.figure })),
  },
  {
    name: "Use cases",
    all: { href: USES_PATH, name: "View all use cases" },
    items: USE_ITEMS.map((u) => ({ href: casePath(u.slug), name: u.name, line: u.line, icon: PAGE_ICON[u.slug] })),
    // Four, three and three, so the columns end close together.
    columns: [
      [{ name: "Corporate", items: cases("corporate") }],
      [{ name: "Litigation", items: cases("litigation") }],
      [{ name: "Employment", items: cases("employment") }, { name: "Real estate", items: cases("real-estate") }],
    ],
  },
  {
    name: "Solutions",
    all: { href: INDUSTRIES_PATH, name: "View all industries" },
    items: [...teams, ...industries],
    // The industries take two of the three columns.
    columns: [[{ name: "For your team", items: teams }], [{ name: "For your industry", items: industries, wide: true }]],
  },
];

/** The four menus in the header. A narrow screen has one Menu button that holds all of them, and the other links. */
export function SiteMenu({ links, login }: { links: { name: string; href: string }[]; login: string }) {
  const [open, setOpen] = useState<Name | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(null);
      box.current?.querySelector<HTMLButtonElement>("[aria-expanded='true']")?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const close = () => setOpen(null);
  const list = (items: Entry[], last?: ReactNode) => (
    <ul>
      {items.map((i) => (
        <li key={i.href}>
          <Link href={i.href} onClick={close}>
            {i.figure ? <Drawing figure={i.figure} /> : <i.icon size={22} aria-hidden />}
            <span><b>{i.name}</b>{i.line}</span>
          </Link>
        </li>
      ))}
      {last}
    </ul>
  );
  // The panels are only there while open. The footer has the same links in the page itself.
  const menu = (name: Name, kind: string, panel: ReactNode) => (
    <div className={kind} key={name}>
      <button type="button" className="m-open" aria-expanded={open === name} onClick={() => setOpen(open === name ? null : name)}>
        {name} <ChevronDown size={16} aria-hidden />
      </button>
      {open === name && <div className="m-panel" data-menu={name}>{panel}</div>}
    </div>
  );

  return (
    <div className="m-set" ref={box}>
      {MENUS.map((m) => {
        const all = <Link href={m.all.href} onClick={close}>{m.all.name}</Link>;
        // With an odd number of pages, this link takes the last place in the grid.
        const inside = !m.columns && m.items.length % 2 === 1;
        return menu(
          m.name,
          "m-wide",
          <>
            {m.columns ? <div className="m-columns">{m.columns.map((c) => <div key={c[0].name} className={c[0].wide ? "m-double" : undefined}>{c.map((g) => <section key={g.name}><p>{g.name}</p>{list(g.items)}</section>)}</div>)}</div> : list(m.items, inside && <li className="m-all">{all}</li>)}
            {!inside && <p className="m-all">{all}</p>}
          </>,
        );
      })}
      {menu(
        "Menu",
        "m-narrow",
        <>
          {MENUS.map((m) => (
            <details key={m.name} name="site-menu">
              <summary>{m.name}<ChevronDown size={18} aria-hidden /></summary>
              <ul>
                {m.items.map((i) => <li key={i.href}><Link href={i.href} onClick={close}><i.icon size={20} aria-hidden />{i.name}</Link></li>)}
                <li className="m-all"><Link href={m.all.href} onClick={close}>{m.all.name}</Link></li>
              </ul>
            </details>
          ))}
          {links.map((l) => <a key={l.name} href={l.href} onClick={close}>{l.name}</a>)}
          <a href={login}>Sign in</a>
        </>,
      )}
    </div>
  );
}
