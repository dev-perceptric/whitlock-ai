import type { StaticImageData } from "next/image";
import Link from "next/link";
import { platformPath } from "@/lib/platform";
import { areaPath } from "@/lib/practice-areas";
import artAsk from "./features/art-ask.webp";
import artCheck from "./features/art-check.webp";
import artDates from "./features/art-dates.webp";
import artDraft from "./features/art-draft.webp";
import artFlow from "./features/art-flow.webp";
import artTable from "./features/art-table.webp";
import ask from "./features/ask.webp";
import askSlip from "./features/ask-slip.webp";
import check from "./features/check.webp";
import dates from "./features/dates.webp";
import draft from "./features/draft.webp";
import flow from "./features/flow.webp";
import table from "./features/table.webp";
import tableSlip from "./features/table-slip.webp";
import { Photo } from "./Photo";

type Feature = {
  name: string;
  text: string;
  to: string;
  /** The app screen, the painting behind it, and the quote shown on top of some screens. */
  screen: StaticImageData;
  art: StaticImageData;
  slip?: StaticImageData;
  alt: string;
};

const FEATURES: Feature[] = [
  {
    name: "Ask your files",
    text: "Ask a question in plain English. Click the number beside an answer to see the sentence it came from.",
    to: platformPath("matter-intelligence"),
    screen: ask,
    art: artAsk,
    slip: askSlip,
    alt: "A question about three contracts, its answer, and the highlighted sentence behind it",
  },
  {
    name: "Compare contracts",
    text: "Choose your contracts and type a question. You get one table, with a row for each contract.",
    to: platformPath("document-review-matrix"),
    screen: table,
    art: artTable,
    slip: tableSlip,
    alt: "A table showing which of three contracts can end early, with a quote from one of them",
  },
  {
    name: "Check a contract",
    text: "Tell Whitlock which terms your firm accepts. It finds the clauses that break them and suggests new wording.",
    to: platformPath("redlining-and-matter-email"),
    screen: check,
    art: artCheck,
    alt: "A clause that fails the firm’s rules, with the suggested wording marked in green",
  },
  {
    name: "Track deadlines",
    text: "Whitlock finds the dates in your signed contracts. You get a reminder 90, 30 and 7 days before each one.",
    to: areaPath("real-estate"),
    screen: dates,
    art: artDates,
    alt: "A list of contract end dates and notice dates, soonest first",
  },
  {
    name: "Write documents",
    text: "Get a first draft based on your files. Edit it on the page, then download it for Word.",
    to: platformPath("work-product-drafting"),
    screen: draft,
    art: artDraft,
    alt: "A draft open in the editor, with buttons to download it for Word or set it out for court",
  },
  {
    name: "Run ready-made tasks",
    text: "Pick a task, such as reviewing an NDA or summarizing a deposition. Whitlock follows the same steps each time.",
    to: platformPath("practice-workflows"),
    screen: flow,
    art: artFlow,
    alt: "The steps of an NDA review: the document, its key terms, then risks and suggested edits",
  },
];

/** What Whitlock does: one real screen, one plain name and two short sentences for each feature. */
export function Features() {
  return (
    <section className="h-wrap f-features" id="features">
      <div className="f-line">
        <h2>What Whitlock does</h2>
        <Link href="/platform" className="f-more">See all features</Link>
      </div>
      <ul>
        {FEATURES.map((f) => (
          <li key={f.name}>
            <div className="f-frame">
              <Photo src={f.art} alt="" className="f-art" />
              <Photo src={f.screen} alt={f.alt} className="f-screen" />
              {f.slip && <Photo src={f.slip} alt="" className="f-slip" />}
            </div>
            <h3><Link href={f.to}>{f.name}</Link></h3>
            <p>{f.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
