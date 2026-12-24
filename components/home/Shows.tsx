import type { StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { TEMPLATES } from "@/lib/templates";
import { CheckDemo } from "./demos/CheckDemo";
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
};

const SHOWS: Show[] = [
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
  },
  {
    id: "depositions",
    look: "side ink",
    title: "Summarize depositions and draft documents",
    text: `A workflow is a set of steps Whitlock runs on your file to give you a first draft. There are ${TEMPLATES.length} ready to use, from NDA reviews to discovery responses.`,
    points: [
      "Page and line numbers help you find the testimony.",
      "Change the steps to suit your firm, or build your own.",
      "Download the result as a Word file.",
    ],
    demo: <WorkflowDemo />,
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
  },
  {
    id: "citations",
    look: "side stone",
    title: "Check the cases you cite",
    text: "Whitlock looks up each case in your brief. It warns you when a case can’t be found, when the name is wrong, or when the case doesn’t back up your sentence.",
    points: [],
    photo: { src: citing, alt: "A smiling lawyer in a navy suit outside an office building" },
    demo: <CheckDemo />,
  },
  {
    id: "email",
    look: "side flip pink",
    title: "File and answer email in Outlook",
    text: "Save a message and its attachments to the right matter, ask about what’s inside, and start from a drafted reply. You press send.",
    points: [],
    photo: { src: answering, alt: "A woman in a red top reading email on her laptop" },
    demo: <OutlookDemo />,
  },
];

/** What Whitlock does, one job to a card, each with a small working copy of that part of the app. */
export function Shows() {
  return (
    <section className="h-wrap h-shows" id="what">
      <h2>What you can do with Whitlock</h2>
      <p className="h-sub">Try the buttons in each example. The files, people and cases are made up.</p>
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
            <div className="h-try">{s.demo}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
