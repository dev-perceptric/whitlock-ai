import { ArrowUpRight, Layers } from "lucide-react";
import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import type { FigureName } from "@/lib/hairline/figures";
import { INDUSTRY_ITEMS, industryPath } from "@/lib/industries";
import { platformPath } from "@/lib/platform";
import { AREA_ITEMS, areaPath, AREAS_PATH } from "@/lib/practice-areas";
import { casePath } from "@/lib/use-cases";
import { Eyebrow } from "./Eyebrow";
import { Wheel } from "./Wheel";

type Kind = { name: string; to: string; text: string; jobs: { name: string; to: string }[] } & ({ screen: string } | { figure: FigureName });

const KINDS: Kind[] = [
  { name: "Litigation", screen: "deposition-2", to: areaPath("litigation"), text: "Establish the facts and prepare for depositions, with every point tied to its page and line.", jobs: [{ name: "Depositions", to: casePath("deposition-digests") }, { name: "Chronologies", to: casePath("case-chronologies") }] },
  { name: "Corporate", screen: "diligence-2", to: areaPath("corporate"), text: "Review agreements, conduct due diligence and keep the issues in one list.", jobs: [{ name: "NDAs", to: casePath("nda-review") }, { name: "Diligence", to: casePath("diligence-issues-lists") }] },
  { name: "Real estate", figure: "house", to: areaPath("real-estate"), text: "Summarize leases and compare whole portfolios.", jobs: [{ name: "Lease abstracts", to: casePath("lease-abstracts") }] },
  { name: "Employment", figure: "badge", to: areaPath("employment"), text: "Review agreements, policies and severance offers.", jobs: [{ name: "Agreements", to: casePath("employment-agreement-review") }, { name: "Severance", to: casePath("severance-review") }] },
  { name: "Personal injury", figure: "pulse", to: areaPath("personal-injury"), text: "Organize medical records. Sample records only at present.", jobs: [{ name: "Timelines", to: platformPath("medical-chronologies") }, { name: "Demands", to: platformPath("settlement-demands") }] },
];

const NAMES = [...AREA_ITEMS.map((a) => ({ name: a.name, href: areaPath(a.slug) })), ...INDUSTRY_ITEMS.map((i) => ({ name: i.name, href: industryPath(i.slug) }))];

/** Practice areas and industries: a list that turns, then a card for each area. */
export function Areas() {
  return (
    <>
      <section className="h-wrap f-turn">
        <div>
          <Eyebrow icon={Layers}>Practice areas</Eyebrow>
          <h2>Built for every practice group and the industries you serve.</h2>
        </div>
        <Wheel items={NAMES} />
      </section>
      <section className="h-wrap f-kinds" aria-label="Practice areas">
        <ul>
          {KINDS.map((k) => (
            <li key={k.name}>
              <div className="f-art">
                {/* eslint-disable-next-line @next/next/no-img-element -- already sized and compressed */}
                {"screen" in k ? <img src={`/demo/${k.screen}.webp`} width={1200} height={750} alt="" loading="lazy" decoding="async" /> : <Drawing figure={k.figure} />}
              </div>
              <h3><Link href={k.to}>{k.name}</Link></h3>
              <p>{k.text}</p>
              <p className="f-chips">{k.jobs.map((j) => <Link key={j.name} href={j.to}>{j.name}</Link>)}</p>
            </li>
          ))}
        </ul>
        <Link href={AREAS_PATH} className="h-btn plain small">Explore practice areas<ArrowUpRight size={14} aria-hidden /></Link>
      </section>
    </>
  );
}
