"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Archive, Briefcase, FileText, MessageSquare, Plus, Search, Table2, Workflow } from "lucide-react";
import { api } from "@/lib/client";

type Hit = { kind: "matter" | "chat" | "vault" | "document" | "workflow" | "review"; id: string; title: string; sub: string; href: string };

const ICON = { matter: Briefcase, chat: MessageSquare, vault: Archive, document: FileText, workflow: Workflow, review: Table2 };
const GROUP = { matter: "Matters", chat: "Threads", vault: "Vaults", document: "Files", review: "Review tables", workflow: "Workflows" };

const ACTIONS: Hit[] = [
  { kind: "chat", id: "new", title: "New thread", sub: "", href: "/chat" },
  { kind: "matter", id: "matters", title: "Go to Matters", sub: "", href: "/matters" },
  { kind: "vault", id: "vaults", title: "Go to Vaults", sub: "", href: "/vault" },
  { kind: "workflow", id: "wfs", title: "Go to Workflows", sub: "", href: "/workflows" },
  { kind: "review", id: "rts", title: "Go to Review tables", sub: "", href: "/review" },
];

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [on, setOn] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await api<{ hits: Hit[] }>(`/api/search?q=${encodeURIComponent(q)}`);
        if (live) {
          setHits(r.hits);
          setOn(0);
        }
      } catch {
        // Search is best effort.
      }
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const list = q.trim() ? hits : [...ACTIONS, ...hits];

  function go(h: Hit) {
    onClose();
    router.push(h.href);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOn((i) => Math.min(i + 1, list.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOn((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && list[on]) go(list[on]);
  }

  let lastGroup = "";
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className="palette" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="palette-input">
          <Search size={17} />
          <input ref={input} type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search matters, threads, Vaults, files..." aria-label="Search" />
          <span className="kbd">esc</span>
        </div>
        <div className="palette-list">
          {list.length === 0 && <div className="palette-group">No results</div>}
          {list.map((h, i) => {
            const isAction = !q.trim() && i < ACTIONS.length;
            const group = isAction ? "Go to" : GROUP[h.kind];
            const head = group !== lastGroup ? <div className="palette-group">{group}</div> : null;
            lastGroup = group;
            const Icon = isAction && h.id === "new" ? Plus : ICON[h.kind];
            return (
              <div key={`${h.kind}-${h.id}`}>
                {head}
                <div className={`palette-item ${i === on ? "on" : ""}`} onMouseEnter={() => setOn(i)} onClick={() => go(h)}>
                  <Icon size={16} />
                  <span className="ellipsis">{h.title}</span>
                  {h.sub && <span className="sub">{h.sub}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
