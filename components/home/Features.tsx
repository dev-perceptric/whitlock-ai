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
    name: "Search matter files",
    text: "Ask a question in plain English and receive an answer from your documents, with each citation linked to its source.",
    to: platformPath("matter-intelligence"),
    screen: ask,
    art: artAsk,
    slip: askSlip,
    alt: "A question about three contracts, its answer, and the highlighted sentence behind it",
  },
  {
    name: "Compare contracts",
    text: "Apply the same questions to every contract and review the answers in a single table, with supporting quotes.",
    to: platformPath("document-review-matrix"),
    screen: table,
    art: artTable,
    slip: tableSlip,
    alt: "A table showing which of three contracts can end early, with a quote from one of them",
  },
  {
    name: "Review contracts",
    text: "Compare an agreement with your firm’s standards. Whitlock identifies clauses that differ and suggests revised wording.",
    to: platformPath("redlining-and-matter-email"),
    screen: check,
    art: artCheck,
    alt: "A clause that fails the firm’s rules, with the suggested wording marked in green",
  },
  {
    name: "Track key dates",
    text: "Monitor renewal and notice dates in signed contracts, with reminders 90, 30 and 7 days in advance.",
    to: areaPath("real-estate"),
    screen: dates,
    art: artDates,
    alt: "A list of contract end dates and notice dates, soonest first",
  },
  {
    name: "Draft documents",
    text: "Prepare first drafts from your matter files, revise them in the editor and download them for Word.",
    to: platformPath("work-product-drafting"),
    screen: draft,
    art: artDraft,
    alt: "A draft open in the editor, with buttons to download it for Word or set it out for court",
  },
  {
    name: "Run workflows",
    text: "Apply consistent steps to recurring tasks, such as NDA review and deposition summaries.",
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
        <h2>One workspace for legal work</h2>
        <Link href="/platform" className="f-more">View all features</Link>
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
