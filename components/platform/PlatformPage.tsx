import { ChevronDown } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Guide } from "@/components/home/demos/Guide";
import { Encore } from "@/components/home/Encore";
import { HOME_CLASS } from "@/components/home/fonts";
import { GALLERY } from "@/components/home/gallery";
import "@/components/home/home.css";
import { Photo } from "@/components/home/Photo";
import { SiteFoot } from "@/components/home/SiteFoot";
import { SiteHead } from "@/components/home/SiteHead";
import { TRIAL_DAYS } from "@/lib/plans";
import { PLATFORM_GROUPS, PLATFORM_ITEMS, platformPath, type PlatformItem } from "@/lib/platform";
import { AREA_ITEMS, AREAS_PATH, areaPath, type AreaItem } from "@/lib/practice-areas";
import { onApp } from "@/lib/site";
import { AreaCards } from "./AreaCards";
import { AreaJobs } from "./AreaJobs";
import { Clips } from "./Clips";
import { EXTRAS } from "./extras";
import type { PlatformContent } from "./pages";
import "./platform.css";

const Cards = ({ items }: { items: PlatformItem[] }) => (
  <ul className="p-cards">
    {items.map((i) => (
      <li key={i.slug}><Link href={platformPath(i.slug)}><b>{i.name}</b><span>{i.line}</span></Link></li>
    ))}
  </ul>
);

/** One Platform page, or a practice area's page when it has an `area`. Without a `name` it's the overview, which lists every tool. */
export function PlatformPage({ page, slug, name, area }: { page: PlatformContent; slug: keyof typeof EXTRAS; name?: string; area?: AreaItem }) {
  const { shows, people, wide } = EXTRAS[slug];
  const demos = page.second ? [page.second, ...shows] : shows;
  const clips = page.points.flatMap(({ clip, title, text }) => (clip ? [{ clip, title, text }] : []));
  const rest = page.points.filter((p) => !p.clip);
  const related = PLATFORM_ITEMS.filter((i) => page.related.includes(i.slug));
  return (
    <div className={HOME_CLASS}>
      <SiteHead />
      <main>
        <section className="h-top">
          {name && <p className="p-crumb">{area ? <Link href={AREAS_PATH}>Practice Areas</Link> : <Link href="/platform">Platform</Link>} <span aria-hidden="true">/</span> <span>{name}</span></p>}
          <h1>{page.h1}</h1>
          <p className="h-lede">{page.lede}</p>
          <div className="h-cta">
            <a href={onApp("/signup")} className="h-btn">Start free trial</a>
            <span>{TRIAL_DAYS} days free. No card needed.</span>
          </div>
          {page.care && <p className="p-care">{page.care}</p>}
          <Guide moves={page.moves}>{page.demo}</Guide>
          <p className="h-note">This is a small working copy, and everything in it is made up. Click inside it to try it yourself.</p>
        </section>

        {!name && (
          <section className="h-wrap" style={{ paddingBottom: 0 }}>
            <h2>Pick the job you want help with</h2>
            <div style={{ marginTop: 40 }}>
              {PLATFORM_GROUPS.map((g) => <div key={g.name} className="p-group"><h3>{g.name}</h3><Cards items={g.items} /></div>)}
            </div>
            <p className="h-sub">Looking for how we keep client files safe? It’s all on our <Link href="/trust">security page</Link>.</p>
          </section>
        )}

        {slug === "areas" && <AreaCards />}
        {area && <AreaJobs area={area.area} />}

        <section className="h-wrap p-points">
          <h2>{page.pointsTitle}</h2>
          <Clips items={clips} />
          {rest.length > 0 && <dl>{rest.map((p) => <div key={p.title}><dt>{p.title}</dt><dd>{p.text}</dd></div>)}</dl>}
        </section>

        <div className="p-wide" style={{ "--down": `${GALLERY[wide].down}%` } as CSSProperties}><Photo src={GALLERY[wide].src} alt={GALLERY[wide].alt} /></div>

        {demos.map((d) => (
          <section key={d.title} className="h-wrap p-second">
            <h2>{d.title}</h2>
            <p className="h-sub">{d.text}</p>
            {"more" in d ? d.more : <Guide moves={d.moves}>{d.demo}</Guide>}
          </section>
        ))}

        <section className="h-wrap p-people">
          <h2>Who it helps</h2>
          <ul>
            {people.map((p) => <li key={p.role}><div><Photo src={GALLERY[p.photo].src} alt={GALLERY[p.photo].alt} /></div><h3>{p.role}</h3><p>{p.text}</p></li>)}
          </ul>
        </section>

        <section className="h-wrap h-day p-day">
          <Photo src={page.photo.src} alt={page.photo.alt} />
          <div>
            <h2>{page.stepsTitle}</h2>
            <ol>{page.steps.map((s) => <li key={s.title}><h3>{s.title}</h3><p>{s.text}</p></li>)}</ol>
          </div>
        </section>

        <section className="h-band">
          <div className="h-wrap h-faq">
            <h2>Good things to ask</h2>
            <div>
              {page.faq.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}<ChevronDown size={18} aria-hidden /></summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {related.length > 0 && (
          <section className="h-wrap">
            <h2>Works well with</h2>
            <div className="p-related"><Cards items={related} /></div>
            {area && <p className="p-others">Other practice areas: {AREA_ITEMS.filter((a) => a.slug !== area.slug).map((a) => <Link key={a.slug} href={areaPath(a.slug)}>{a.name}</Link>)}</p>}
          </section>
        )}

        <Encore
          signup={onApp("/signup")}
          title="Try it on the sample files"
          text="A new account comes with three made-up contracts and a finished review table, so you can look around before you add anything. We’d love to show you around."
        />
      </main>
      <SiteFoot />
    </div>
  );
}
