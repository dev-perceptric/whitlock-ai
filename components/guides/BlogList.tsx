"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import type { GuideCard } from "@/lib/guides";
import { BlogCard } from "./BlogCard";

/** Every article, with a search box that narrows the list as you type. */
export function BlogList({ cards }: { cards: GuideCard[] }) {
  const [text, setText] = useState("");
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const found = cards.filter((c) => words.every((w) => `${c.h1} ${c.description}`.toLowerCase().includes(w)));
  return (
    <>
      <div className="b-bar">
        <p aria-live="polite">{found.length} {found.length === 1 ? "article" : "articles"}</p>
        <label>
          <Search size={18} aria-hidden />
          <span className="f-hidden">Search articles</span>
          <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search articles" />
        </label>
      </div>
      <ul className="b-cards">{found.map((c, i) => <BlogCard key={c.href} card={c} heading="h2" wide={!words.length && i === 0} />)}</ul>
      {!found.length && <p className="b-none">No articles match “{text}”. Try a shorter search, such as “lease”.</p>}
    </>
  );
}
