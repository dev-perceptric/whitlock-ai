import Link from "next/link";
import { AppDemo } from "@/components/demo/AppDemo";
import { Closing } from "@/components/home/Closing";
import { Faq } from "@/components/home/Faq";
import "@/components/platform/platform.css";
import { PublicShell } from "@/components/PublicShell";
import { COMPANY } from "@/lib/company";
import { readGuide } from "@/lib/guide-text";
import { guideItem, guidePath, GUIDES_PATH, guideText, type Guide } from "@/lib/guides";
import { TRIAL_DAYS } from "@/lib/plans";
import { onApp, onSite } from "@/lib/site";
import { Blocks } from "./Blocks";
import { GuideCards } from "./GuideCards";
import "./guides.css";

const FAQ_ID = "questions";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

/** What the page is, in the form search engines read. */
const aboutPage = (g: Guide) => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Article",
      headline: g.h1,
      description: g.description,
      dateModified: g.checked,
      mainEntityOfPage: onSite(guidePath(g.slug)),
      author: { "@type": "Organization", name: "Whitlock", url: onSite("/") },
      publisher: { "@type": "Organization", name: COMPANY },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Guides", item: onSite(GUIDES_PATH) },
        { "@type": "ListItem", position: 2, name: g.h1, item: onSite(guidePath(g.slug)) },
      ],
    },
  ],
});

export function GuidePage({ guide }: { guide: Guide }) {
  const { intro: [lede, ...intro], sections, faq } = readGuide(guideText(guide.slug));
  const demo = guide.demo && <AppDemo name={guide.demo} />;
  const next = guide.next.flatMap((slug) => guideItem(slug) ?? []);
  const sources = sections.filter((s) => s.id === "sources");
  const main = sections.filter((s) => s.id !== "sources");
  return (
    <PublicShell last={<><GuideCards title="Read next" guides={next} /><Closing title="Try Whitlock at your firm" /></>}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutPage(guide)).replaceAll("<", "\\u003c") }} />
      <article className="s-text g-page">
        <p className="p-crumb"><Link href={GUIDES_PATH}>Guides</Link> <span aria-hidden="true">/</span> <span>{guide.kind === "how-to" ? "How-to" : "Software"}</span></p>
        <h1>{guide.h1}</h1>
        <p className="s-date">By the Whitlock team. Updated {day(guide.checked)}.</p>
        {lede.kind === "p" && <p className="g-lede">{lede.text}</p>}
        <div className="h-cta">
          <a href={onApp("/signup")} className="h-btn">Start free trial</a>
          <span>{TRIAL_DAYS}-day free trial. No credit card required.</span>
        </div>
        <Blocks blocks={intro} demo={demo} />
        <nav className="s-toc" aria-label="Contents">
          <h2>Contents</h2>
          <ol>{[...main, { id: FAQ_ID, title: "Frequently asked questions" }].map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}</ol>
        </nav>
        {main.map((s) => <section key={s.id} id={s.id}><h2>{s.title}</h2><Blocks blocks={s.blocks} demo={demo} /></section>)}
        <section id={FAQ_ID} className="f-faq g-faq"><h2>Frequently asked questions</h2><Faq items={faq} open /></section>
        {sources.map((s) => <section key={s.id} id={s.id}><h2>{s.title}</h2><Blocks blocks={s.blocks} /></section>)}
      </article>
    </PublicShell>
  );
}
