import { ArrowUpRight, Layers } from "lucide-react";
import Link from "next/link";
import { AREA_PROOFS } from "@/components/platform/AreaCards";
import { PageArt } from "@/components/platform/PageArt";
import { INDUSTRY_ITEMS, industryPath } from "@/lib/industries";
import { platformPath } from "@/lib/platform";
import { AREA_ITEMS, areaPath, AREAS_PATH, type AreaSlug } from "@/lib/practice-areas";
import { casePath } from "@/lib/use-cases";
import { Eyebrow } from "./Eyebrow";
import { Wheel } from "./Wheel";

type Kind = { name: string; area: AreaSlug; text: string; jobs: { name: string; to: string }[] };

const KINDS: Kind[] = [
  { name: "Litigation", area: "litigation", text: "Get the timeline, the key admissions and draft discovery responses, with the page and line for each.", jobs: [{ name: "Depositions", to: casePath("deposition-digests") }, { name: "Chronologies", to: casePath("case-chronologies") }] },
  { name: "Corporate", area: "corporate", text: "Turn a data room into a ranked issues list, and find the contracts that need consent.", jobs: [{ name: "NDAs", to: casePath("nda-review") }, { name: "Diligence", to: casePath("diligence-issues-lists") }] },
  { name: "Real estate", area: "real-estate", text: "Get each lease on one page, with reminders before notice dates.", jobs: [{ name: "Lease abstracts", to: casePath("lease-abstracts") }] },
  { name: "Employment", area: "employment", text: "Find the terms that may not hold up, and draft the severance reply.", jobs: [{ name: "Agreements", to: casePath("employment-agreement-review") }, { name: "Severance", to: casePath("severance-review") }] },
  { name: "Personal injury", area: "personal-injury", text: "Go from records to demand letter. Sample records only at present.", jobs: [{ name: "Timelines", to: platformPath("medical-chronologies") }, { name: "Demands", to: platformPath("settlement-demands") }] },
];

const NAMES = [...AREA_ITEMS.map((a) => ({ name: a.name, href: areaPath(a.slug) })), ...INDUSTRY_ITEMS.map((i) => ({ name: i.name, href: industryPath(i.slug) }))];

/** Practice areas and industries: a list that turns, then a card for each area. */
export function Areas() {
  return (
    <>
      <section className="h-wrap f-turn">
        <div>
          <Eyebrow icon={Layers}>Practice areas</Eyebrow>
          <h2>See what Whitlock does for your practice</h2>
        </div>
        <Wheel items={NAMES} />
      </section>
      <section className="h-wrap f-kinds" aria-label="Practice areas">
        <ul>
          {KINDS.map((k) => (
            <li key={k.name}>
              <PageArt name={AREA_PROOFS[k.area]} />
              <h3><Link href={areaPath(k.area)}>{k.name}</Link></h3>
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
