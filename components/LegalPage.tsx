import type { ReactNode } from "react";
import { PublicShell } from "./PublicShell";

export type LegalSection = { id: string; title: string; body: ReactNode };

/** The terms and the privacy policy: a short summary, a contents list and numbered sections. */
export function LegalPage({ title, updated, intro, summary, sections }: { title: string; updated: string; intro: ReactNode; summary: string[]; sections: LegalSection[] }) {
  return (
    <PublicShell>
      <article className="s-text">
        <h1>{title}</h1>
        <p className="s-date">Last updated: {updated}</p>
        <div className="s-intro">{intro}</div>
        <div className="s-short">
          <h2>In short</h2>
          <ul>{summary.map((s) => <li key={s}>{s}</li>)}</ul>
          <p>This summary is for convenience. The full text below applies.</p>
        </div>
        <nav className="s-toc" aria-label="Contents">
          <h2>Contents</h2>
          <ol>{sections.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}</ol>
        </nav>
        {sections.map((s, i) => (
          <section key={s.id} id={s.id}>
            <h2>{i + 1}. {s.title}</h2>
            {s.body}
          </section>
        ))}
      </article>
    </PublicShell>
  );
}
