import Link from "next/link";
import type { ReactNode } from "react";
import { AppDemo } from "@/components/demo/AppDemo";
import { Drawing } from "@/components/Drawing";
import { Closing } from "@/components/home/Closing";
import { Faq } from "@/components/home/Faq";
import { HOME_CLASS } from "@/components/home/fonts";
import "@/components/home/home.css";
import "@/components/home/front.css";
import { GALLERY } from "@/components/home/gallery";
import { Photo } from "@/components/home/Photo";
import { SiteFoot } from "@/components/home/SiteFoot";
import { SiteHead } from "@/components/home/SiteHead";
import { TRIAL_DAYS } from "@/lib/plans";
import { PLATFORM_ITEMS, platformPath, type PlatformItem } from "@/lib/platform";
import { onApp } from "@/lib/site";
import { Clips } from "./Clips";
import type { Extra } from "./extras";
import type { PlatformContent } from "./pages";
import { Process } from "./Process";
import "./platform.css";

const Cards = ({ items }: { items: PlatformItem[] }) => (
  <ul className="p-cards">
    {items.map((i) => (
      <li key={i.slug}><Link href={platformPath(i.slug)}><Drawing figure={i.figure} flush /><b>{i.name}</b><span>{i.line}</span></Link></li>
    ))}
  </ul>
);

type PageProps = {
  page: PlatformContent;
  /** The feature in the app. The overview has several to pick from. */
  demo: ReactNode;
  extra: Extra;
  /** The page's name in the trail at the top. */
  name?: string;
  /** What comes right after the first demo. */
  top?: ReactNode;
};

/** The layout shared by the Platform pages. */
export function PlatformPage({ page, demo, extra, name, top }: PageProps) {
  const { shows, people } = extra;
  const clips = page.points.flatMap(({ clip, title, text }) => (clip ? [{ clip, title, text }] : []));
  const drawn = page.points.flatMap(({ figure, title, text }) => (figure ? [{ figure, title, text }] : []));
  const related = PLATFORM_ITEMS.filter((i) => page.related.includes(i.slug));
  return (
    <div className={HOME_CLASS}>
      <SiteHead />
      <main>
        <section className="h-top">
          {name && <p className="p-crumb"><Link href="/platform">Features</Link> <span aria-hidden="true">/</span> <span>{name}</span></p>}
          <h1>{page.h1}</h1>
          <p className="h-lede">{page.lede}</p>
          <div className="h-cta">
            <a href={onApp("/signup")} className="h-btn">Start free trial</a>
            <span>{TRIAL_DAYS}-day free trial. No credit card required.</span>
          </div>
          {page.care && <p className="p-care">{page.care}</p>}
          {demo}
        </section>

        <section className="h-wrap p-how">
          <h2>How it works</h2>
          <Process steps={page.how} outcome={page.outcome} />
        </section>

        {top}

        <section className="h-wrap p-points">
          <h2>{page.pointsTitle}</h2>
          <Clips items={clips} />
          {drawn.length > 0 && <ul className="p-drawn">{drawn.map((p) => <li key={p.title}><Drawing figure={p.figure} /><h3>{p.title}</h3><p>{p.text}</p></li>)}</ul>}
        </section>

        {page.second && (
          <section className="h-wrap p-second">
            <h2>{page.second.title}</h2>
            <p className="h-sub">{page.second.text}</p>
            {page.second.more}
          </section>
        )}

        {shows.map((s) => (
          <section key={s.title} className="h-wrap p-second">
            <h2>{s.title}</h2>
            <p className="h-sub">{s.text}</p>
            <AppDemo name={s.demo} />
          </section>
        ))}

        <section className="h-wrap p-people">
          <h2>Whitlock for legal teams</h2>
          <ul>
            {people.map((p) => <li key={p.role}><div><Photo src={GALLERY[p.photo].src} alt={GALLERY[p.photo].alt} /></div><h3>{p.role}</h3><p>{p.text}</p></li>)}
          </ul>
        </section>

        <section className="h-wrap f-faq p-faq">
          <h2>Frequently asked questions</h2>
          <div><Faq items={page.faq} /></div>
        </section>

        {related.length > 0 && (
          <section className="h-wrap p-related">
            <h2>Related features</h2>
            <Cards items={related} />
          </section>
        )}

        <Closing title="Try Whitlock at your firm" />
      </main>
      <SiteFoot />
    </div>
  );
}
