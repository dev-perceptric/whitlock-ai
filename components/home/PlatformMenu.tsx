"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PLATFORM_GROUPS, platformPath } from "@/lib/platform";
import { AREA_ITEMS, AREAS_PATH, areaPath } from "@/lib/practice-areas";
import { USES_PATH } from "@/lib/use-cases";

/** The Platform menu in the header. On a phone it also holds the links there's no room for. */
export function PlatformMenu({ login }: { login: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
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

  const close = () => setOpen(false);
  return (
    <div className="m-box" ref={box}>
      <button ref={button} type="button" className="m-open" aria-expanded={open} aria-controls="platform-menu" onClick={() => setOpen(!open)}>
        Platform <ChevronDown size={16} aria-hidden />
      </button>
      <div className="m-panel" id="platform-menu" hidden={!open}>
        {PLATFORM_GROUPS.map((g) => (
          <div key={g.name}>
            <p>{g.name}</p>
            <ul>
              {g.items.map((i) => (
                <li key={i.slug}>
                  <Link href={platformPath(i.slug)} onClick={close}>
                    <b>{i.name}</b>
                    <span>{i.line}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="m-areas">
          <p>By practice area</p>
          <ul>
            {AREA_ITEMS.map((a) => <li key={a.slug}><Link href={areaPath(a.slug)} onClick={close}>{a.name}</Link></li>)}
          </ul>
        </div>
        <div className="m-more">
          <Link href="/platform" onClick={close}>See the whole platform</Link>
          <Link href={AREAS_PATH} onClick={close}>See all practice areas</Link>
          <Link href={USES_PATH} onClick={close}>See all use cases</Link>
          <Link href="/trust" onClick={close}>Confidentiality and ethical walls</Link>
          <Link href="/pricing" onClick={close} className="m-phone">Pricing</Link>
          <a href={login} className="m-phone">Sign in</a>
        </div>
      </div>
    </div>
  );
}
