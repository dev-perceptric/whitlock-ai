"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type SectionTab = { id: string; label: string; icon: React.ReactNode; body: React.ReactNode };

/**
 * A long page cut into sections, with a list of them at the side. The address keeps the open one (#billing), and a
 * link to anything inside a section, such as #connections, opens the section that holds it.
 */
export function Sections({ tabs, links = [], label }: { tabs: SectionTab[]; links?: { href: string; label: string; icon: React.ReactNode }[]; label: string }) {
  const [open, setOpen] = useState(tabs[0].id);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const follow = () => {
      const wanted = decodeURIComponent(window.location.hash.slice(1));
      const target = wanted ? document.getElementById(wanted) : null;
      const section = target?.closest<HTMLElement>("[data-section]");
      if (!section || !box.current?.contains(section)) return;
      setOpen(section.dataset.section ?? "");
      if (target !== section) requestAnimationFrame(() => target?.scrollIntoView({ block: "start" }));
    };
    follow();
    window.addEventListener("hashchange", follow);
    window.addEventListener("popstate", follow);
    // A link in the app to another part of this page changes the address without a hashchange event.
    const nav = (window as { navigation?: EventTarget }).navigation;
    nav?.addEventListener("currententrychange", follow);
    return () => {
      window.removeEventListener("hashchange", follow);
      window.removeEventListener("popstate", follow);
      nav?.removeEventListener("currententrychange", follow);
    };
  }, []);

  const go = (id: string) => {
    setOpen(id);
    window.history.replaceState(window.history.state, "", `#${id}`);
  };

  return (
    <div className="sections" ref={box}>
      <nav className="sections-nav" aria-label={label}>
        {tabs.map((t) => (
          <button type="button" key={t.id} className={open === t.id ? "on" : ""} aria-current={open === t.id ? "true" : undefined} onClick={() => go(t.id)} data-testid={`section-${t.id}`}>
            {t.icon} {t.label}
          </button>
        ))}
        {links.length > 0 && <span className="sections-line" />}
        {links.map((l) => (
          <Link key={l.href} href={l.href}>
            {l.icon} {l.label}
          </Link>
        ))}
      </nav>
      <div className="sections-body">
        {tabs.map((t) => (
          <section key={t.id} id={t.id} data-section={t.id} aria-label={t.label} hidden={open !== t.id}>
            {t.body}
          </section>
        ))}
      </div>
    </div>
  );
}
