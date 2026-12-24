import type { ReactNode } from "react";
import { TEMPLATES } from "@/lib/templates";
import { CheckDemo } from "./demos/CheckDemo";
import { InjuryDemo } from "./demos/InjuryDemo";
import { OutlookDemo } from "./demos/OutlookDemo";
import { TableDemo } from "./demos/TableDemo";
import { WordDemo } from "./demos/WordDemo";
import { WorkflowDemo } from "./demos/WorkflowDemo";

type Show = { look: string; title: string; text: string; care?: string; demo: ReactNode };

const SHOWS: Show[] = [
  {
    look: "wide stone",
    title: "Compare a stack of contracts in one table",
    text: "Ask a question once, and Whitlock answers it for every file. Click an answer to read the exact words, or take the whole table into Excel.",
    demo: <TableDemo />,
  },
  {
    look: "pink",
    title: "Mark up contracts in Word",
    text: "Whitlock finds risky terms and suggests new wording. Your edits go in as tracked changes.",
    demo: <WordDemo />,
  },
  {
    look: "ink",
    title: "Summarize depositions and draft documents",
    text: `Run a ready-made workflow on your file and get a first draft back. There are ${TEMPLATES.length} to start with, from NDA reviews to discovery responses.`,
    demo: <WorkflowDemo />,
  },
  {
    look: "wide tape",
    title: "Turn medical records into a demand letter",
    text: "Whitlock builds the timeline, adds up the bills and spots missing records. Then it drafts the letter, with a source for each fact.",
    care: "Please use made-up records for now. We’re still putting the medical privacy agreements in place.",
    demo: <InjuryDemo />,
  },
  {
    look: "stone",
    title: "Check the cases you cite",
    text: "Whitlock looks up each case in a brief and warns you when it can’t find one, or when the name is wrong.",
    demo: <CheckDemo />,
  },
  {
    look: "pink",
    title: "File and answer email in Outlook",
    text: "Save a message and its attachments to the right matter, then start from a drafted reply. You press send.",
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
          <article key={s.title} className={`h-show ${s.look}`}>
            <div className="h-say">
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {s.care && <p className="h-care">{s.care}</p>}
            </div>
            <div className="h-try">{s.demo}</div>
          </article>
        ))}
      </div>
    </section>
  );
}
