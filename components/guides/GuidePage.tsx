import Link from "next/link";
import { AppDemo } from "@/components/demo/AppDemo";
import { Closing } from "@/components/home/Closing";
import { Faq } from "@/components/home/Faq";
import "@/components/platform/platform.css";
import { PublicShell } from "@/components/PublicShell";
import { COMPANY } from "@/lib/company";
import { readGuide } from "@/lib/guide-text";
import { guideCard, guidePath, GUIDES_PATH, liveText, nextGuides, type Guide } from "@/lib/guides";
import { TRIAL_DAYS } from "@/lib/plans";
import { onApp, onSite } from "@/lib/site";
import { Blocks } from "./Blocks";
import { Contents } from "./Contents";
import { Cover } from "./Cover";
import { GuideCards } from "./GuideCards";
import "./guides.css";

const FAQ_ID = "questions";
const KINDS: Record<Guide["kind"], string> = { "how-to": "How-to", list: "Software", versus: "Comparison", pricing: "Pricing" };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

const month = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", timeZone: "UTC" });

/** What the page is, in the form search engines read. */
const aboutPage = (g: Guide) => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Article",
      headline: g.h1,
      description: g.description,
      datePublished: g.date,
      dateModified: g.date > g.checked ? g.date : g.checked,
      mainEntityOfPage: onSite(guidePath(g.slug)),
      author: { "@type": "Organization", name: "Whitlock", url: onSite("/") },
      publisher: { "@type": "Organization", name: COMPANY },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Blog", item: onSite(GUIDES_PATH) },
        { "@type": "ListItem", position: 2, name: g.h1, item: onSite(guidePath(g.slug)) },
      ],
    },
  ],
});

export function GuidePage({ guide }: { guide: Guide }) {
  const { intro, sections, faq } = readGuide(liveText(guide.slug));
  const card = guideCard(guide);
  const demo = guide.demo && <AppDemo name={guide.demo} />;
  const sources = sections.filter((s) => s.id === "sources");
  const main = sections.filter((s) => s.id !== "sources");
  return (
    <PublicShell last={<><GuideCards title="Read next" guides={nextGuides(guide)} /><Closing title="Try Whitlock at your firm" /></>}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutPage(guide)).replaceAll("<", "\\u003c") }} />
      <article>
        <header className="b-head">
          <p className="p-crumb"><Link href={GUIDES_PATH}>Blog</Link> <span aria-hidden="true">/</span> <span>{KINDS[guide.kind]}</span></p>
          <h1>{guide.h1}</h1>
          <p className="b-meta"><span className="b-by">By the Whitlock team</span><span aria-hidden="true">·</span>{day(guide.date)}<span aria-hidden="true">·</span>{card.minutes} min read</p>
          <div className="h-cta">
            <a href={onApp("/signup")} className="h-btn">Start free trial</a>
            <span>{TRIAL_DAYS}-day free trial. No credit card required.</span>
          </div>
          <Cover {...card} wide />
        </header>
        <div className="b-body">
          <Contents entries={[...main.map(({ id, title, n }) => ({ id, title, n })), { id: FAQ_ID, title: "Frequently asked questions" }, ...sources.map(({ id, title }) => ({ id, title }))]} />
          <div className="s-text g-page">
            <Blocks blocks={intro} demo={demo} />
            {guide.kind !== "how-to" && <p className="b-note">Whitlock is our product. Facts about the other tools come from their own websites, checked in {month(guide.checked)}.</p>}
            {main.map((s) => <section key={s.id} id={s.id}>{s.n ? <h3 className="b-tool"><span>{s.n}</span>{s.title}</h3> : <h2>{s.title}</h2>}<Blocks blocks={s.blocks} demo={demo} /></section>)}
            <section id={FAQ_ID} className="f-faq g-faq"><h2>Frequently asked questions</h2><Faq items={faq} open /></section>
            {sources.map((s) => <section key={s.id} id={s.id}><h2>{s.title}</h2><Blocks blocks={s.blocks} /></section>)}
          </div>
        </div>
      </article>
    </PublicShell>
  );
}
