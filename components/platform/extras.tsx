import type { ReactNode } from "react";
import { AskDemo } from "@/components/home/demos/AskDemo";
import type { Move } from "@/components/home/demos/Guide";
import { HandOverDemo } from "@/components/home/demos/HandOverDemo";
import { InjuryDemo } from "@/components/home/demos/InjuryDemo";
import { TableDemo } from "@/components/home/demos/TableDemo";
import type { PhotoName } from "@/components/home/gallery";
import type { PlatformSlug } from "@/lib/platform";
import type { AreaSlug } from "@/lib/practice-areas";
import { BuildDemo } from "./demos/BuildDemo";
import { ClosingDemo } from "./demos/ClosingDemo";
import { DatesDemo } from "./demos/DatesDemo";
import { HandbookDemo } from "./demos/HandbookDemo";
import { KnewDemo } from "./demos/KnewDemo";
import { MatrixDemo } from "./demos/MatrixDemo";
import { RequestDemo } from "./demos/RequestDemo";
import { SpecialsDemo } from "./demos/SpecialsDemo";

export type Show = { title: string; text: string; demo: ReactNode; moves: Move[] };
export type Helped = { role: string; text: string; photo: PhotoName };
export type Extra = {
  /** More to try, after the page's own demos. */
  shows: Show[];
  /** Who at the firm this helps. The photos are stock, so no one here is named or quoted. */
  people: [Helped, Helped, Helped];
  /** The wide photo above the steps. */
  wide: PhotoName;
};

const TABLE_MOVES: Move[] = [
  { say: "Ask in the chat", click: ".r-up", hold: 1500 },
  { say: "Open a source", click: ".t-turn:nth-child(1) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(1)[data-done]", hold: 2600 },
  { say: "Ask a follow-up", click: ".r-up", hold: 1500 },
  { say: "Check that one too", click: ".t-turn:nth-child(2) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(2)[data-done]", hold: 2600 },
];

const KNEW: Show = {
  title: "Ask who knew, and when",
  text: "Pick a question to see the answer, how sure Whitlock is, and the earliest file that shows it. The crash is made up.",
  demo: <KnewDemo />,
  moves: [
    { say: "Ask about Doyle", click: ".n-ask button:nth-of-type(1)", hold: 3400 },
    { say: "Follow one person", click: ".n-who button:nth-of-type(1)", hold: 2200 },
    { say: "Ask about Keller", click: ".n-ask button:nth-of-type(2)", hold: 3400 },
  ],
};

const REQUEST: Show = {
  title: "Chase a missing record",
  text: "See why a record is on the list, draft the letter, and mark what came back. Whitlock keeps track, and you do the sending.",
  demo: <RequestDemo />,
  moves: [
    { say: "Draft the letter", click: ".j-next", hold: 2600 },
    { say: "Mark it as sent", click: ".j-next", hold: 2200 },
    { say: "See the next gap", click: ".i-miss button:nth-of-type(3)", hold: 2600 },
    { say: "Draft that one", click: ".j-next", hold: 2800 },
  ],
};

const CLOSING: Show = {
  title: "Keep a closing on track",
  text: "Pick an item to read the section that asks for it, then update where it stands. The deal is made up.",
  demo: <ClosingDemo />,
  moves: [
    { say: "Open an item", click: ".i-miss button:nth-of-type(2)", hold: 2600 },
    { say: "Mark it done", click: ".l-states button:nth-of-type(4)", hold: 2200 },
    { say: "Find what’s open", click: ".i-miss button:nth-of-type(3)", hold: 2600 },
    { say: "Ask for it", click: ".l-states button:nth-of-type(2)", hold: 2400 },
  ],
};

const BUILD: Show = {
  title: "Build one from a sentence",
  text: "Describe the job the way you’d brief a colleague. Then look over the steps, add your own and save it.",
  demo: <BuildDemo />,
  moves: [
    { say: "Describe the job", click: ".b-go", hold: 900 },
    { say: "Add your own step", click: ".b-add", after: ".b-steps[data-on]", hold: 2600 },
    { say: "Save it", click: ".b-save", hold: 2800 },
  ],
};

export const EXTRAS: Record<PlatformSlug | AreaSlug | "overview" | "areas", Extra> = {
  overview: {
    shows: [
      {
        title: "Ask your files a question",
        text: "This is the sample from a new account. Ask something, then open a source to see the words on the page.",
        demo: <AskDemo />,
        moves: [
          { say: "Ask a question", click: ".a-next button:nth-of-type(1)", hold: 3400 },
          { say: "Open a source", click: ".a-answer li:nth-child(2) button", hold: 2800 },
          { say: "Ask another", click: ".a-next button:nth-of-type(2)", hold: 4000 },
        ],
      },
      {
        title: "Check a stack of contracts",
        text: "Each file is a row and each question is a column. Open any answer to see the quote behind it.",
        demo: <MatrixDemo />,
        moves: [
          { say: "Open an answer", click: ".x-demo tbody tr:nth-child(1) td:nth-of-type(2) button" },
          { say: "Verify the row", click: ".x-ok", hold: 1700 },
          { say: "Spot the odd one", click: ".x-demo tbody tr:nth-child(3) td:nth-of-type(2) button", hold: 2600 },
        ],
      },
    ],
    people: [
      { role: "Partners", text: "Read a short answer before the call, then open the page behind anything you’d like to check.", photo: "partner" },
      { role: "Associates", text: "Start from a draft instead of a blank page, and spend your time on the parts that need judgment.", photo: "typing" },
      { role: "Paralegals", text: "Keep records, dates and requests in one place, so you can answer “do we have that?” without a hunt.", photo: "laptops" },
    ],
    wide: "walking",
  },

  "matter-intelligence": {
    shows: [KNEW, { title: "Ask four leases at once", text: "One question brings back an answer from each file, with a source you can open.", demo: <TableDemo />, moves: TABLE_MOVES }],
    people: [
      { role: "The lawyer new to the case", text: "Catch up by asking what happened, who was there and what’s still in dispute.", photo: "listening" },
      { role: "The partner on a call", text: "Find the clause while the client is still on the line, and see the page it’s on.", photo: "calling" },
      { role: "The paralegal with the file", text: "Point a colleague to the exact page, instead of the folder it’s somewhere inside.", photo: "paralegal" },
    ],
    wide: "clipboard",
  },

  "document-review-matrix": {
    shows: [{ title: "Start smaller, in a chat", text: "For a handful of files you can ask in the chat and get a small table back. Move to a review table when the set grows.", demo: <TableDemo />, moves: TABLE_MOVES }],
    people: [
      { role: "Associates in diligence", text: "Read the answers that look odd first, and leave the routine ones for a quick check.", photo: "focus" },
      { role: "Paralegals", text: "Take a share of the rows, mark each one verified, and see at a glance what’s left.", photo: "desk" },
      { role: "Partners", text: "Open the finished table in Excel, with the quote and page for each answer on a second sheet.", photo: "stone" },
    ],
    wide: "three",
  },

  "work-product-drafting": {
    shows: [CLOSING],
    people: [
      { role: "Associates", text: "Get a first draft on the page early, while there’s still time to make the argument better.", photo: "plants" },
      { role: "Partners", text: "Edit the wording yourself, right on the draft, and keep the original in case you want it back.", photo: "steps" },
      { role: "Legal assistants", text: "Put a finished draft on court paper without fighting the margins and line numbers.", photo: "thinking" },
    ],
    wide: "judge",
  },

  "practice-workflows": {
    shows: [BUILD],
    people: [
      { role: "The person who’s great at it", text: "Write down how you review an NDA once, and let the rest of the firm start from your steps.", photo: "lookout" },
      { role: "The person learning", text: "See each step and what came out of it, which is a kinder way to learn than a finished memo.", photo: "red" },
      { role: "The person in charge", text: "Give clients the same careful first pass, whoever happens to pick up the file.", photo: "citing" },
    ],
    wide: "leaning",
  },

  "redlining-and-matter-email": {
    shows: [
      {
        title: "Or hand over the whole contract",
        text: "Working in the browser instead? Attach the contract, pick the fixes you want, and download the redline for Word.",
        demo: <HandOverDemo />,
        moves: [
          { say: "Attach the contract", click: ".r-attach", hold: 1500 },
          { say: "Say what you need", click: ".r-up", hold: 2600 },
          { say: "Pick the fixes", click: ".r-rule:nth-of-type(2) button[aria-pressed='false']", after: ".r-reply", hold: 1700 },
          { say: "Download the redline", click: ".r-go", hold: 3600 },
        ],
      },
    ],
    people: [
      { role: "Contract lawyers", text: "Work through a list of issues beside the document, with the reason for each edit written out.", photo: "laptops" },
      { role: "Busy partners", text: "Ask what a long thread decided before you answer it, then start from a drafted reply.", photo: "street" },
      { role: "Whoever files the email", text: "Save the message and its attachments to the matter in one go, before they get lost in an inbox.", photo: "answering" },
    ],
    wide: "pair",
  },

  "medical-chronologies": {
    shows: [REQUEST],
    people: [
      { role: "Paralegals", text: "Start from a dated list with page numbers, and put your time into the visits that matter most.", photo: "laptops" },
      { role: "Case managers", text: "See which providers still owe you records, with the late ones at the top.", photo: "desk" },
      { role: "Trial lawyers", text: "Know about a gap in care long before anyone asks your client to explain it.", photo: "stone" },
    ],
    wide: "doctor",
  },

  "medical-specials": {
    shows: [
      {
        title: "Follow the bills into the letter",
        text: "The same visits and charges sit behind the timeline and the demand, so the numbers match when you draft.",
        demo: <InjuryDemo />,
        moves: [
          { say: "Open a charge", click: ".i-rows button:nth-of-type(3)", hold: 2600 },
          { say: "Read the demand", click: ".i-tabs button:nth-of-type(3)", hold: 2600 },
          { say: "Check a source", click: ".i-cite:nth-of-type(3)", hold: 2800 },
        ],
      },
    ],
    people: [
      { role: "Paralegals", text: "Add up a stack of bills without retyping each one, and settle the repeats as you go.", photo: "typing" },
      { role: "Lawyers", text: "Explain any number in the demand, because each one opens the bill it came from.", photo: "partner" },
      { role: "Office managers", text: "See which bills still haven’t arrived, so someone can ask before the letter is due.", photo: "administrator" },
    ],
    wide: "meeting",
  },

  "settlement-demands": {
    shows: [
      {
        title: "Settle the bills first",
        text: "The specials section starts from these figures, so it helps to clear the repeats before you draft.",
        demo: <SpecialsDemo />,
        moves: [
          { say: "Open a bill", click: ".i-rows li:nth-child(2) > button", hold: 2400 },
          { say: "Look at the repeat", click: ".i-rows li:nth-child(3) > button", hold: 2600 },
          { say: "Leave it out", click: ".y-out", hold: 3200 },
        ],
      },
    ],
    people: [
      { role: "Injury lawyers", text: "Spend the afternoon on the story and the number, with the facts already in order.", photo: "citing" },
      { role: "Associates", text: "Draft a section, check its sources, and send it up for approval with nothing left to guess.", photo: "thinking" },
      { role: "Paralegals", text: "Fill in the notes Whitlock leaves, such as time off work, while the partner reads the rest.", photo: "red" },
    ],
    wide: "clipboard",
  },

  "personal-injury": {
    shows: [REQUEST],
    people: [
      { role: "Injury lawyers", text: "See what helps and hurts the claim on day one, while there’s still time to do something about it.", photo: "lookout" },
      { role: "Paralegals", text: "Turn a pile of records into a timeline, and see which ones never came.", photo: "paralegal" },
      { role: "Intake teams", text: "Pull the key facts out of an accident report, and list who to call next.", photo: "listening" },
    ],
    wide: "doctor",
  },

  litigation: {
    shows: [KNEW],
    people: [
      { role: "Trial lawyers", text: "Walk into a deposition with an outline built on the documents and the admissions you want.", photo: "steps" },
      { role: "Associates", text: "Get through a long transcript faster, with page and line numbers ready for the motion.", photo: "focus" },
      { role: "Paralegals", text: "Build the chronology from every file, and point out where two of them disagree.", photo: "laptops" },
    ],
    wide: "judge",
  },

  corporate: {
    shows: [CLOSING],
    people: [
      { role: "Deal lawyers", text: "Find the contracts that need consent early, so a closing isn’t waiting on a letter.", photo: "street" },
      { role: "Associates", text: "Work through the data room by risk, and keep the quote next to every issue you raise.", photo: "plants" },
      { role: "In-house teams", text: "Give each NDA the same first read, and send only the hard ones to outside lawyers.", photo: "associate" },
    ],
    wide: "handshake",
  },

  "real-estate": {
    shows: [
      {
        title: "Stay ahead of the next date",
        text: "Open a date to read its clause, then mark it done or ask for a reminder in a week. The leases are made up.",
        demo: <DatesDemo />,
        moves: [
          { say: "Open a date", click: ".e-row:nth-of-type(2)", hold: 2600 },
          { say: "Put it off a week", click: ".e-later", hold: 2200 },
          { say: "Go to the urgent one", click: ".e-row:nth-of-type(1)", hold: 2600 },
          { say: "Mark it done", click: ".e-done", hold: 2600 },
        ],
      },
    ],
    people: [
      { role: "Leasing lawyers", text: "Answer a client’s question about one clause without rereading the whole lease.", photo: "stone" },
      { role: "Paralegals", text: "Abstract a portfolio with section numbers, so anyone can check a term later.", photo: "typing" },
      { role: "Portfolio teams", text: "See which renewals are coming up, and which leases don’t follow the usual terms.", photo: "calling" },
    ],
    wide: "walking",
  },

  employment: {
    shows: [
      {
        title: "Put the handbook to the test",
        text: "Pick a topic to see what the handbook says, what it leaves out and wording you could add. The handbook is made up.",
        demo: <HandbookDemo />,
        moves: [
          { say: "Use the wording", click: ".g-use", hold: 2600 },
          { say: "Try another topic", click: ".i-tabs button:nth-of-type(2)", hold: 3200 },
          { say: "Add that too", click: ".g-use", hold: 2600 },
        ],
      },
    ],
    people: [
      { role: "Lawyers for employees", text: "Turn a severance offer into a short list of asks, with the reply already started.", photo: "associate" },
      { role: "Lawyers for employers", text: "Check an agreement against the place someone works, before it’s signed.", photo: "citing" },
      { role: "HR and in-house teams", text: "Find the handbook policy that applies, and see where the wording has fallen behind.", photo: "answering" },
    ],
    wide: "welcome",
  },

  areas: {
    shows: [{ ...BUILD, title: "Don’t see your kind of work? Describe it", text: "You can build a workflow for any job your firm repeats. Say what you’d like done, look over the steps, then save it." }],
    people: [
      { role: "Firms with a mix of work", text: "Run a lease in the morning and a deposition after lunch, without learning a new tool for each one.", photo: "partner" },
      { role: "Practice group leads", text: "Change the ready-made steps to match how your group works, so everyone starts from the same version.", photo: "paralegal" },
      { role: "Lawyers new to an area", text: "Read the steps before you run them. They’re a handy list of what to look for in that kind of file.", photo: "typing" },
    ],
    wide: "leaning",
  },
};
