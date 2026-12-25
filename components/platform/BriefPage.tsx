import Link from "next/link";
import type { ReactNode } from "react";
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
import type { FigureName } from "@/lib/hairline/figures";
import { TRIAL_DAYS } from "@/lib/plans";
import { platformItem, platformPath, type PlatformSlug } from "@/lib/platform";
import { onApp } from "@/lib/site";
import { caseItem, casePath, type UseItem } from "@/lib/use-cases";
import { figureFor } from "@/lib/workflow-figures";
import type { Brief, LearnBrief } from "./brief";
import { Clips } from "./Clips";
import "./platform.css";
import { Process } from "./Process";

type NextLink = { href: string; name: string; line: string; figure: FigureName };

export const toCase = (i: UseItem): NextLink => ({ href: casePath(i.slug), name: i.name, line: i.line, figure: figureFor(i.workflow) });
export const toFeature = (slug: PlatformSlug): NextLink[] => {
  const item = platformItem(slug);
  return item ? [{ href: platformPath(slug), name: item.name, line: item.line, figure: item.figure }] : [];
};

export const toLearn = (learn: LearnBrief["learn"]): NextLink[] => learn.flatMap((slug) => {
  const useCase = caseItem(slug);
  return useCase ? [toCase(useCase)] : toFeature(slug as PlatformSlug);
});

type PageProps = {
  page: Brief;
  /** The job in the app. An overview page has several to pick from. */
  demo: ReactNode;
  /** On an overview page, the cards that lead to the others. They come before the demo. */
  cards?: ReactNode;
  up?: { name: string; href: string; here: string };
  /** Where to go from here. Three or four links, so the row is always full. */
  next?: { title: string; links: NextLink[] };
};

/** The short layout shared by the practice-area and use-case pages. */
export function BriefPage({ page, demo, cards, up, next }: PageProps) {
  const photo = GALLERY[page.photo];
  return (
    <div className={HOME_CLASS}>
      <SiteHead />
      <main>
        <section className="h-top">
          {up && <p className="p-crumb"><Link href={up.href}>{up.name}</Link> <span aria-hidden="true">/</span> <span>{up.here}</span></p>}
          <h1>{page.h1}</h1>
          <p className="h-lede">{page.lede}</p>
          <div className="h-cta">
            <a href={onApp("/signup")} className="h-btn">Start free trial</a>
            <span>{TRIAL_DAYS}-day free trial. No credit card required.</span>
          </div>
          {page.care && <p className="p-care">{page.care}</p>}
          {!cards && demo}
        </section>

        {cards}

        {page.does && (
          <section className="h-wrap p-points">
            <h2>What Whitlock does</h2>
            <Clips items={page.does} />
          </section>
        )}

        {cards && (
          <section className="h-wrap p-try">
            <h2>Try an example</h2>
            {demo}
          </section>
        )}

        <section className="h-wrap p-how">
          <h2>How it works</h2>
          <Process steps={page.how} outcome={page.outcome} />
        </section>

        {next && (
          <section className="h-wrap p-related">
            <h2>{next.title}</h2>
            <ul className={next.links.length === 4 ? "p-cards p-tools" : "p-cards p-trio"}>
              {next.links.map((l) => (
                <li key={l.href}><Link href={l.href}><Drawing figure={l.figure} flush /><b>{l.name}</b><span>{l.line}</span></Link></li>
              ))}
            </ul>
          </section>
        )}

        <section className="h-wrap f-faq">
          <Photo src={photo.src} alt={photo.alt} />
          <div>
            <h2>Frequently asked questions</h2>
            <Faq items={page.faq} open />
          </div>
        </section>

        <Closing title={page.closing ?? "Try Whitlock at your firm"} />
      </main>
      <SiteFoot />
    </div>
  );
}
