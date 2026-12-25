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
};

const TABLE_MOVES: Move[] = [
  { say: "Compare the leases", click: ".r-up", hold: 1500 },
  { say: "Open a source", click: ".t-turn:nth-child(1) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(1)[data-done]", hold: 2600 },
  { say: "Ask a follow-up", click: ".r-up", hold: 1500 },
  { say: "Verify the answer", click: ".t-turn:nth-child(2) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(2)[data-done]", hold: 2600 },
];

const KNEW: Show = {
  title: "Fact analysis",
  text: "Establish who knew what, and when. Each answer includes a confidence level and the earliest supporting document.",
  demo: <KnewDemo />,
  moves: [
    { say: "Ask a question", click: ".n-ask button:nth-of-type(1)", hold: 3400 },
    { say: "Filter by person", click: ".n-who button:nth-of-type(1)", hold: 2200 },
    { say: "Ask about a witness", click: ".n-ask button:nth-of-type(2)", hold: 3400 },
  ],
};

const REQUEST: Show = {
  title: "Record requests",
  text: "Review the reason a record is listed, prepare the request letter and track the response through to receipt.",
  demo: <RequestDemo />,
  moves: [
    { say: "Prepare the letter", click: ".j-next", hold: 2600 },
    { say: "Mark as sent", click: ".j-next", hold: 2200 },
    { say: "Select another record", click: ".i-miss button:nth-of-type(3)", hold: 2600 },
    { say: "Prepare the next letter", click: ".j-next", hold: 2800 },
  ],
};

const CLOSING: Show = {
  title: "Closing management",
  text: "Track each closing item, open the section that requires it and update its status.",
  demo: <ClosingDemo />,
  moves: [
    { say: "Open an item", click: ".i-miss button:nth-of-type(2)", hold: 2600 },
    { say: "Mark as complete", click: ".l-states button:nth-of-type(4)", hold: 2200 },
    { say: "Review an open item", click: ".i-miss button:nth-of-type(3)", hold: 2600 },
    { say: "Update the status", click: ".l-states button:nth-of-type(2)", hold: 2400 },
  ],
};

const BUILD: Show = {
  title: "Create a custom workflow",
  text: "Describe the task in plain English, review the proposed steps, and save the workflow for your firm.",
  demo: <BuildDemo />,
  moves: [
    { say: "Describe the task", click: ".b-go", hold: 900 },
    { say: "Add a step", click: ".b-add", after: ".b-steps[data-on]", hold: 2600 },
    { say: "Save the workflow", click: ".b-save", hold: 2800 },
  ],
};

export const EXTRAS: Record<PlatformSlug | AreaSlug | "overview" | "areas", Extra> = {
  overview: {
    shows: [
      {
        title: "Search matter files",
        text: "Ask a question and open a citation to review the supporting passage.",
        demo: <AskDemo />,
        moves: [
          { say: "Ask a question", click: ".a-next button:nth-of-type(1)", hold: 3400 },
          { say: "Open a source", click: ".a-answer li:nth-child(2) button", hold: 2800 },
          { say: "Ask a follow-up", click: ".a-next button:nth-of-type(2)", hold: 4000 },
        ],
      },
      {
        title: "Compare contracts",
        text: "Each contract is a row and each question is a column. Select an answer to view the supporting quote.",
        demo: <MatrixDemo />,
        moves: [
          { say: "Open an answer", click: ".x-demo tbody tr:nth-child(1) td:nth-of-type(2) button" },
          { say: "Verify the row", click: ".x-ok", hold: 1700 },
          { say: "Identify an exception", click: ".x-demo tbody tr:nth-child(3) td:nth-of-type(2) button", hold: 2600 },
        ],
      },
    ],
    people: [
      { role: "Partners", text: "Review concise answers and open the supporting documents.", photo: "formal" },
      { role: "Associates", text: "Begin with a draft and focus on legal analysis.", photo: "typing" },
      { role: "Paralegals", text: "Manage records, dates and requests in one place.", photo: "laptops" },
    ],
  },

  "matter-intelligence": {
    shows: [KNEW, { title: "Search across several documents", text: "One question returns an answer from each document, with a linked source.", demo: <TableDemo />, moves: TABLE_MOVES }],
    people: [
      { role: "Lawyers joining a matter", text: "Understand the facts, the parties and the open issues.", photo: "listening" },
      { role: "Partners", text: "Locate a clause during a client call and view it in context.", photo: "calling" },
      { role: "Paralegals", text: "Direct colleagues to the exact page of a document.", photo: "paralegal" },
    ],
  },

  "document-review-matrix": {
    shows: [{ title: "Tables in chat", text: "For smaller sets of documents, request a comparison directly in the chat.", demo: <TableDemo />, moves: TABLE_MOVES }],
    people: [
      { role: "Associates", text: "Prioritize unusual answers during due diligence.", photo: "focus" },
      { role: "Paralegals", text: "Verify assigned documents and monitor progress.", photo: "desk" },
      { role: "Partners", text: "Review the completed table in Excel with its sources.", photo: "stone" },
    ],
  },

  "work-product-drafting": {
    shows: [CLOSING],
    people: [
      { role: "Associates", text: "Prepare a first draft early in the process.", photo: "plants" },
      { role: "Partners", text: "Revise the wording directly and retain the original.", photo: "steps" },
      { role: "Legal assistants", text: "Apply court formatting without manual layout.", photo: "thinking" },
    ],
  },

  "practice-workflows": {
    shows: [BUILD],
    people: [
      { role: "Practice leads", text: "Record the firm’s preferred approach and share it.", photo: "lookout" },
      { role: "Junior lawyers", text: "Review each step and its result.", photo: "red" },
      { role: "Managing partners", text: "Maintain consistent standards across the firm.", photo: "citing" },
    ],
  },

  "redlining-and-matter-email": {
    shows: [
      {
        title: "Contract review in the browser",
        text: "Attach a contract, select the edits you accept and download the redline for Word.",
        demo: <HandOverDemo />,
        moves: [
          { say: "Attach a contract", click: ".r-attach", hold: 1500 },
          { say: "Request a review", click: ".r-up", hold: 2600 },
          { say: "Select the edits", click: ".r-rule:nth-of-type(2) button[aria-pressed='false']", after: ".r-reply", hold: 1700 },
          { say: "Download the redline", click: ".r-go", hold: 3600 },
        ],
      },
    ],
    people: [
      { role: "Contract lawyers", text: "Review issues beside the document, with reasons for each edit.", photo: "laptops" },
      { role: "Partners", text: "Review long email threads and prepare a reply.", photo: "street" },
      { role: "Legal assistants", text: "File messages and attachments to the correct matter.", photo: "answering" },
    ],
  },

  "medical-chronologies": {
    shows: [REQUEST],
    people: [
      { role: "Paralegals", text: "Begin with a dated list that includes page references.", photo: "laptops" },
      { role: "Case managers", text: "Monitor outstanding records by provider.", photo: "desk" },
      { role: "Trial lawyers", text: "Identify gaps in care before they are raised by the insurer.", photo: "stone" },
    ],
  },

  "medical-specials": {
    shows: [
      {
        title: "Connected to the demand letter",
        text: "The timeline, billing summary and demand letter draw on the same records, so the figures remain consistent.",
        demo: <InjuryDemo />,
        moves: [
          { say: "Open a charge", click: ".i-rows button:nth-of-type(3)", hold: 2600 },
          { say: "Read the demand", click: ".i-tabs button:nth-of-type(3)", hold: 2600 },
          { say: "Open a source", click: ".i-cite:nth-of-type(3)", hold: 2800 },
        ],
      },
    ],
    people: [
      { role: "Paralegals", text: "Total bills without entering each charge manually.", photo: "typing" },
      { role: "Lawyers", text: "Support every figure in the demand with a source.", photo: "stone" },
      { role: "Office managers", text: "Identify bills that have not been received.", photo: "administrator" },
    ],
  },

  "settlement-demands": {
    shows: [
      {
        title: "Medical specials",
        text: "Review the bills and resolve possible duplicates before preparing the specials section.",
        demo: <SpecialsDemo />,
        moves: [
          { say: "Open a bill", click: ".i-rows li:nth-child(2) > button", hold: 2400 },
          { say: "Review a duplicate", click: ".i-rows li:nth-child(3) > button", hold: 2600 },
          { say: "Exclude it", click: ".y-out", hold: 3200 },
        ],
      },
    ],
    people: [
      { role: "Injury lawyers", text: "Focus on strategy and valuation, with the facts organized.", photo: "citing" },
      { role: "Associates", text: "Draft, verify and submit each section for approval.", photo: "thinking" },
      { role: "Paralegals", text: "Complete the details marked for confirmation.", photo: "red" },
    ],
  },

  "personal-injury": {
    shows: [REQUEST],
    people: [
      { role: "Injury lawyers", text: "Assess the strengths and weaknesses of a claim early.", photo: "lookout" },
      { role: "Paralegals", text: "Organize records and identify those outstanding.", photo: "paralegal" },
      { role: "Intake teams", text: "Extract the key facts from an accident report.", photo: "listening" },
    ],
  },

  litigation: {
    shows: [KNEW],
    people: [
      { role: "Trial lawyers", text: "Prepare depositions around the documents and your objectives.", photo: "steps" },
      { role: "Associates", text: "Review long transcripts with page and line references.", photo: "focus" },
      { role: "Paralegals", text: "Build a chronology and identify conflicting documents.", photo: "laptops" },
    ],
  },

  corporate: {
    shows: [CLOSING],
    people: [
      { role: "Deal lawyers", text: "Identify required consents early in the transaction.", photo: "street" },
      { role: "Associates", text: "Review the data room by risk, with a source for each issue.", photo: "plants" },
      { role: "In-house teams", text: "Apply a consistent initial review to every NDA.", photo: "drafting" },
    ],
  },

  "real-estate": {
    shows: [
      {
        title: "Key date management",
        text: "Open a date to read the underlying clause, mark it as complete or schedule a further reminder.",
        demo: <DatesDemo />,
        moves: [
          { say: "Open a date", click: ".e-row:nth-of-type(2)", hold: 2600 },
          { say: "Schedule a reminder", click: ".e-later", hold: 2200 },
          { say: "Open an urgent date", click: ".e-row:nth-of-type(1)", hold: 2600 },
          { say: "Mark as complete", click: ".e-done", hold: 2600 },
        ],
      },
    ],
    people: [
      { role: "Leasing lawyers", text: "Respond to client questions about specific clauses.", photo: "stone" },
      { role: "Paralegals", text: "Prepare abstracts with section references.", photo: "typing" },
      { role: "Portfolio managers", text: "Monitor renewals and non-standard terms.", photo: "calling" },
    ],
  },

  employment: {
    shows: [
      {
        title: "Handbook review",
        text: "Select a topic to review the current policy, identify gaps and consider suggested wording.",
        demo: <HandbookDemo />,
        moves: [
          { say: "Accept the wording", click: ".g-use", hold: 2600 },
          { say: "Select another topic", click: ".i-tabs button:nth-of-type(2)", hold: 3200 },
          { say: "Accept the next change", click: ".g-use", hold: 2600 },
        ],
      },
    ],
    people: [
      { role: "Employee counsel", text: "Prepare a focused response to a severance offer.", photo: "desk" },
      { role: "Employer counsel", text: "Review agreements against the relevant jurisdiction.", photo: "citing" },
      { role: "HR and in-house teams", text: "Identify policies that require an update.", photo: "answering" },
    ],
  },

  areas: {
    shows: [{ ...BUILD, title: "Custom workflows", text: "Create a workflow for any recurring task. Describe the work, review the proposed steps and save it for your firm." }],
    people: [
      { role: "General practice firms", text: "Use one platform across several areas of law.", photo: "citing" },
      { role: "Practice group leads", text: "Adapt the standard steps for your team.", photo: "paralegal" },
      { role: "Lawyers new to an area", text: "Review the steps to understand what each document requires.", photo: "typing" },
    ],
  },
};
