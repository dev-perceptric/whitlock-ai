import type { StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { TEMPLATES } from "@/lib/templates";
import { CheckDemo } from "./demos/CheckDemo";
import { DraftDemo } from "./demos/DraftDemo";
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
    text: "Whitlock checks a contract against your playbook, which is your firm’s list of terms you accept, and suggests the fixes.",
    points: [
      "Take or leave each fix.",
      "Pick any words in an answer to ask about just that part.",
    ],
    demo: <HandOverDemo />,
    moves: [
      { say: "Attach the contract", click: ".r-attach", hold: 1500 },
      { say: "Say what you need", click: ".r-up", hold: 2600 },
      { say: "Pick the fixes", click: ".r-rule:nth-of-type(2) button[aria-pressed='false']", after: ".r-reply", hold: 1700 },
      { say: "Download the redline", click: ".r-go", hold: 3600 },
    ],
  },
  {
    id: "compare",
    look: "tall stone",
    title: "Compare a stack of contracts in one table",
    text: "Ask in the chat, and Whitlock answers for every file, side by side.",
    points: [
      "Each answer links to the exact words and the page.",
      "For a bigger set, build a review table. Your team can mark answers verified and take it into Excel.",
    ],
    demo: <TableDemo />,
    moves: [
      { say: "Ask in the chat", click: ".r-up", hold: 1500 },
      { say: "Open a source", click: ".t-turn:nth-child(1) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(1)[data-done]", hold: 2600 },
      { say: "Ask a follow-up", click: ".r-up", hold: 1500 },
      { say: "Check that one too", click: ".t-turn:nth-child(2) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(2)[data-done]", hold: 2600 },
    ],
  },
  {
    id: "word",
    look: "tall pink",
    title: "Mark up contracts in Word",
    text: "Whitlock finds risky terms and suggests new wording. You choose what goes in.",
    points: [
      "Your edits go in as tracked changes.",
      "Add your firm’s playbook, and Whitlock checks against it.",
    ],
    photo: { src: drafting, alt: "A lawyer in a striped blazer working on a laptop" },
    demo: <WordDemo />,
    moves: [
      { say: "Apply a fix", click: ".d-issue:nth-child(2) .d-yes", hold: 2800 },
      { say: "Skip one", click: ".d-issue:nth-child(4) .d-do button:nth-of-type(2)", hold: 1700 },
      { say: "Apply the last", click: ".d-issue:nth-child(3) .d-yes", hold: 2800 },
    ],
  },
  {
    id: "drafts",
    look: "tall ink",
    title: "Edit a draft, then lay it out for court",
    text: "Open any answer as a document and type on it. Your changes save on their own, and the original stays in the chat in case you want it back.",
    points: [
      "Choose standard court paper or California’s 28 numbered lines.",
      "Follow-up questions use the version you edited.",
    ],
    care: "Local rules vary, so please check them before you file.",
    demo: <DraftDemo />,
    moves: [
      { say: "Fix the wording", click: ".q-fix[aria-pressed='false']", hold: 2600 },
      { say: "Add a caption", click: ".q-bar div button:nth-of-type(2)", hold: 2600 },
      { say: "Try California", click: ".q-bar div button:nth-of-type(3)", hold: 3000 },
      { say: "Take it into Word", click: ".q-go" },
    ],
  },
  {
    id: "depositions",
    look: "side stone",
    title: "Summarize depositions and draft documents",
    text: `A workflow is a set of steps Whitlock runs on your file to give you a first draft. There are ${TEMPLATES.length} ready to use.`,
    points: [
      "Page and line numbers help you find the testimony.",
      "Change the steps to suit your firm.",
    ],
    demo: <WorkflowDemo />,
    moves: [
      { say: "Run it on a file", click: ".f-run", hold: 900 },
      { say: "See admissions", click: ".f-tabs button:nth-of-type(1)", after: ".f-out[data-on]", hold: 2800 },
      { say: "Plan next steps", click: ".f-tabs button:nth-of-type(2)", hold: 2800 },
    ],
  },
  {
    id: "injury",
    look: "tall tape",
    title: "Turn medical records into a demand letter",
    text: "Whitlock builds the timeline, adds up the bills and drafts the letter for you to approve.",
    points: [
      "It finds missing records and writes the letters asking for them.",
    ],
    care: "Please use made-up records for now. We’re still putting the medical privacy agreements in place.",
    photo: { src: client, alt: "A lawyer smiling across the table at two clients" },
    demo: <InjuryDemo />,
    moves: [
      { say: "Build the timeline", click: ".i-rows button:nth-of-type(2)", hold: 2400 },
      { say: "Find missing records", click: ".i-tabs button:nth-of-type(2)", hold: 2400 },
      { say: "Draft the letter", click: ".i-tabs button:nth-of-type(3)", hold: 3200 },
      { say: "Check a source", click: ".i-cite:nth-of-type(3)", hold: 2800 },
    ],
  },
  {
    id: "citations",
    look: "side ink",
    title: "Check the cases you cite",
    text: "Whitlock looks up each case in your brief and warns you when something’s wrong.",
    points: [],
    photo: { src: citing, alt: "A smiling lawyer in a navy suit outside an office building" },
    demo: <CheckDemo />,
    moves: [
      { say: "A good citation", click: ".c-demo li:nth-child(1) button" },
      { say: "A wrong name", click: ".c-demo li:nth-child(2) button", hold: 2600 },
      { say: "A missing case", click: ".c-demo li:nth-child(3) button", hold: 2600 },
    ],
  },
  {
    id: "email",
    look: "side flip pink",
    title: "File and answer email in Outlook",
    text: "Save a message to the right matter, ask about it, and start from a drafted reply.",
    points: [],
    photo: { src: answering, alt: "A woman in a red top reading email on her laptop" },
    demo: <OutlookDemo />,
    moves: [
      { say: "Save it", click: ".o-go" },
      { say: "Ask about it", click: ".o-tabs button:nth-of-type(2)", hold: 2600 },
      { say: "Draft a reply", click: ".o-tabs button:nth-of-type(3)", hold: 2800 },
    ],
  },
];

/** What Whitlock does, one job to a card, each with a small working copy of that part of the app. */
export function Shows() {
  return (
    <section className="h-wrap h-shows" id="examples">
      <h2>Try each one yourself</h2>
      <p className="h-sub">These are small working copies of the app. Each one plays by itself, and you can click inside to take over.</p>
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
