import Link from "next/link";
import { platformPath } from "@/lib/platform";
import { areaPath } from "@/lib/practice-areas";
import { casePath } from "@/lib/use-cases";
import { GALLERY } from "./gallery";
import { Photo } from "./Photo";

type Kind = { name: string; photo: keyof typeof GALLERY; to: string; text: string; jobs: { name: string; to: string }[] };

const KINDS: Kind[] = [
  { name: "Litigation", photo: "clipboard", to: areaPath("litigation"), text: "Organize the facts and prepare for depositions.", jobs: [{ name: "Depositions", to: casePath("deposition-digests") }, { name: "Chronologies", to: casePath("case-chronologies") }] },
  { name: "Corporate", photo: "handshake", to: areaPath("corporate"), text: "Review agreements and conduct due diligence.", jobs: [{ name: "NDAs", to: casePath("nda-review") }, { name: "Diligence", to: casePath("diligence-issues-lists") }] },
  { name: "Real estate", photo: "walking", to: areaPath("real-estate"), text: "Abstract leases and compare portfolios.", jobs: [{ name: "Lease abstracts", to: casePath("lease-abstracts") }] },
  { name: "Employment", photo: "welcome", to: areaPath("employment"), text: "Review agreements, policies and severance offers.", jobs: [{ name: "Agreements", to: casePath("employment-agreement-review") }, { name: "Severance", to: casePath("severance-review") }] },
  { name: "Personal injury", photo: "doctor", to: areaPath("personal-injury"), text: "Organize medical records. Sample records only at present.", jobs: [{ name: "Timelines", to: platformPath("medical-chronologies") }, { name: "Demands", to: platformPath("settlement-demands") }] },
  { name: "Other practice areas", photo: "three", to: platformPath("practice-workflows"), text: "Create workflows that follow your firm’s process.", jobs: [{ name: "All use cases", to: "/use-cases" }] },
];

/** Practice areas, each with the jobs people come for. */
export function Work() {
  return (
    <section className="h-wrap f-work">
      <h2>Built for your practice area</h2>
      <ul>
        {KINDS.map((k) => (
          <li key={k.name}>
            <Photo src={GALLERY[k.photo].src} alt="" className={`f-${k.photo}`} />
            <div>
              <h3>{k.name}</h3>
              <p>{k.text}</p>
              <p className="f-go">
                <Link href={k.to}>Explore<span className="f-hidden">: {k.name}</span></Link>
                {k.jobs.map((j) => <Link key={j.name} href={j.to} className="f-chip">{j.name}</Link>)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
