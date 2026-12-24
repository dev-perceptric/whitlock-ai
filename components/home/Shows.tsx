import type { StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { TEMPLATES } from "@/lib/templates";
import { CheckDemo } from "./demos/CheckDemo";
import { Guide, type Move } from "./demos/Guide";
import { HandOverDemo } from "./demos/HandOverDemo";
import { InjuryDemo } from "./demos/InjuryDemo";
import { OutlookDemo } from "./demos/OutlookDemo";
import { TableDemo } from "./demos/TableDemo";
import { WordDemo } from "./demos/WordDemo";
import { WorkflowDemo } from "./demos/WorkflowDemo";
import { Photo } from "./Photo";
import answering from "./photos/answering.webp";
import citing from "./photos/citing.webp";
import client from "./photos/client.webp";
import drafting from "./photos/drafting.webp";

/** `tall` puts the demo under the words at full width. `side` puts them next to each other. */
type Show = {
  id: string;
  look: string;
  title: string;
  text: string;
  points: string[];
  care?: string;
  photo?: { src: StaticImageData; alt: string };
  demo: ReactNode;
  /** What the demo does by itself, in order. */
  moves: Move[];
};

const SHOWS: Show[] = [
  {
    id: "hand-over",
    look: "tall ink",
    title: "Hand over a contract, get a redline back",
    text: "Attach a file and say what you need. Whitlock reads it, checks it against your firm’s playbook and suggests the fixes. A playbook is your list of terms you accept and terms you don’t.",
    points: [
      "Take or leave each fix, then download a Word file with tracked changes.",
      "Pick any words in an answer to ask about just that part.",
      "If a quote isn’t word for word in the file, Whitlock warns you.",
    ],
    demo: <HandOverDemo />,
    moves: [
      { say: "Attach the contract", click: ".r-attach", hold: 1500 },
      { say: "Say what you need", click: ".r-up", hold: 3200 },
      { say: "Pick the fixes", click: ".r-rule:nth-of-type(3) button[aria-pressed='false']", after: ".r-reply", hold: 1700 },
      { say: "Ask about one part", click: ".r-about", hold: 5200 },
      { say: "Download the redline", click: ".r-go", hold: 4200 },
    ],
  },
  {
    id: "compare",
    look: "tall stone",
    title: "Compare a stack of contracts in one table",
    text: "Ask a question once, and Whitlock answers it for every file. It saves you from opening forty leases to find one clause.",
    points: [
      "Each answer opens the exact words, with the page number.",
      "Share the files out, then flag or verify answers as you go.",
      "Take the finished table into Excel for your client.",
    ],
    demo: <TableDemo />,
    moves: [
      { say: "Add a question", click: ".t-asks > button:nth-of-type(2)", hold: 900 },
      { say: "Open an answer", click: ".t-demo tbody tr:nth-child(3) td button", after: ".t-open[data-on]" },
      { say: "Flag it", click: ".t-open button:nth-of-type(2)", hold: 1400 },
      { say: "Show what’s flagged", click: ".t-asks > div button:nth-of-type(2)" },
      { say: "Export to Excel", click: ".t-export" },
    ],
  },
  {
    id: "word",
    look: "tall pink",
    title: "Mark up contracts in Word",
    text: "Whitlock reads the contract beside you, finds risky terms and suggests new wording. You choose what goes in.",
    points: [
      "Your edits go in as tracked changes, so the other side sees them as usual.",
      "Add your firm’s playbook, and Whitlock checks each clause against it.",
    ],
    photo: { src: drafting, alt: "A lawyer in a striped blazer working on a laptop" },
    demo: <WordDemo />,
    moves: [
      { say: "Find the clause", click: ".d-issue:nth-child(2) .d-find" },
      { say: "Apply a fix", click: ".d-issue:nth-child(2) .d-yes", hold: 2600 },
      { say: "Skip one", click: ".d-issue:nth-child(3) .d-do button:nth-of-type(2)", hold: 1500 },
      { say: "Apply the rest", click: ".d-all", hold: 3000 },
    ],
  },
  {
    id: "depositions",
    look: "side stone",
    title: "Summarize depositions and draft documents",
    text: `A workflow is a set of steps Whitlock runs on your file to give you a first draft. There are ${TEMPLATES.length} ready to use, from NDA reviews to discovery responses.`,
    points: [
      "Page and line numbers help you find the testimony.",
      "Change the steps to suit your firm, or build your own.",
      "Download the result as a Word file.",
    ],
    demo: <WorkflowDemo />,
    moves: [
      { say: "Run it on a file", click: ".f-run", hold: 900 },
      { say: "Read the topics", click: ".f-tabs button:nth-of-type(1)", after: ".f-out[data-on]", hold: 2600 },
      { say: "See the admissions", click: ".f-tabs button:nth-of-type(2)", hold: 2800 },
      { say: "Plan the follow-ups", click: ".f-tabs button:nth-of-type(3)", hold: 2800 },
    ],
  },
  {
    id: "injury",
    look: "tall tape",
    title: "Turn medical records into a demand letter",
    text: "Whitlock builds the timeline, adds up the bills and drafts the letter one section at a time. You approve each section before it goes out.",
    points: [
      "It points out long gaps in care and records that seem to be missing.",
      "It writes the letters asking for those records, and tracks the replies.",
    ],
    care: "Please use made-up records for now. We’re still putting the medical privacy agreements in place.",
    photo: { src: client, alt: "A lawyer smiling across the table at two clients" },
    demo: <InjuryDemo />,
    moves: [
      { say: "Open a visit", click: ".i-rows > div:nth-child(3) button" },
      { say: "Add up the bills", click: ".i-tabs button:nth-of-type(2)" },
      { say: "Find missing records", click: ".i-tabs button:nth-of-type(3)", hold: 2600 },
      { say: "Draft the letter", click: ".i-tabs button:nth-of-type(4)", hold: 2600 },
      { say: "Check a source", click: ".i-cite:nth-of-type(4)", hold: 2600 },
      { say: "Approve it", click: ".i-letter section button:not(.i-cite)" },
    ],
  },
  {
    id: "citations",
    look: "side ink",
    title: "Check the cases you cite",
    text: "Whitlock looks up each case in your brief. It warns you when a case can’t be found, when the name is wrong, or when the case doesn’t back up your sentence.",
    points: [],
    photo: { src: citing, alt: "A smiling lawyer in a navy suit outside an office building" },
    demo: <CheckDemo />,
    moves: [
      { say: "A case that fits", click: ".c-demo li:nth-child(1) button" },
      { say: "One that half fits", click: ".c-demo li:nth-child(2) button", hold: 2800 },
      { say: "A wrong name", click: ".c-demo li:nth-child(3) button", hold: 2800 },
      { say: "One that isn’t there", click: ".c-demo li:nth-child(4) button", hold: 2800 },
    ],
  },
  {
    id: "email",
    look: "side flip pink",
    title: "File and answer email in Outlook",
    text: "Save a message and its attachments to the right matter, ask about what’s inside, and start from a drafted reply. You press send.",
    points: [],
    photo: { src: answering, alt: "A woman in a red top reading email on her laptop" },
    demo: <OutlookDemo />,
    moves: [
      { say: "Save it", click: ".o-go" },
      { say: "Ask about it", click: ".o-tabs button:nth-of-type(2)", hold: 2800 },
      { say: "Draft a reply", click: ".o-tabs button:nth-of-type(3)", hold: 2800 },
      { say: "Review the lease", click: ".o-tabs button:nth-of-type(4)", hold: 2800 },
    ],
  },
];

/** What Whitlock does, one job to a card, each with a small working copy of that part of the app. */
export function Shows() {
  return (
    <section className="h-wrap h-shows" id="what">
      <h2>What you can do with Whitlock</h2>
      <p className="h-sub">Each example plays by itself. Click inside one to try it. The files, people and cases are made up.</p>
      <div>
        {SHOWS.map((s) => (
          <article key={s.id} id={s.id} className={`h-show ${s.look}`} data-photo={s.photo ? true : undefined}>
            <div className="h-say">
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {s.points.length > 0 && <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>}
              {s.care && <p className="h-care">{s.care}</p>}
            </div>
            {s.photo && <Photo src={s.photo.src} alt={s.photo.alt} className="h-shot" />}
            <div className="h-try"><Guide moves={s.moves}>{s.demo}</Guide></div>
          </article>
        ))}
      </div>
    </section>
  );
}
