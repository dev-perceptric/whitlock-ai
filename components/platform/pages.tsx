import type { ReactNode } from "react";
import { AskDemo } from "@/components/home/demos/AskDemo";
import { CheckDemo } from "@/components/home/demos/CheckDemo";
import { DraftDemo } from "@/components/home/demos/DraftDemo";
import type { Move } from "@/components/home/demos/Guide";
import { HandOverDemo } from "@/components/home/demos/HandOverDemo";
import { InjuryDemo } from "@/components/home/demos/InjuryDemo";
import { OutlookDemo } from "@/components/home/demos/OutlookDemo";
import { WordDemo } from "@/components/home/demos/WordDemo";
import { WorkflowDemo } from "@/components/home/demos/WorkflowDemo";
import { Jobs } from "@/components/home/Jobs";
import type { PlatformSlug } from "@/lib/platform";
import { TEMPLATES } from "@/lib/templates";
import { DemandDemo } from "./demos/DemandDemo";
import { MatrixDemo } from "./demos/MatrixDemo";
import { SpecialsDemo } from "./demos/SpecialsDemo";
import type { FigureName } from "@/lib/hairline/figures";
import type { Outcome } from "@/lib/hairline/line";
import type { ClipName } from "./scenes";

type Item = { title: string; text: string };
/** A point plays as a short scene, or has a line drawing beside its text. */
type Point = Item & ({ clip: ClipName; figure?: never } | { figure: FigureName; clip?: never });
type Demo = { demo: ReactNode; moves: Move[] };

export type PlatformContent = Demo & {
  /** The page's name in search results and browser tabs. */
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** Something people need to know before they rely on this. */
  care?: string;
  pointsTitle: string;
  points: Point[];
  /** The job in three steps, and what the drawing of them ends in. */
  how: [Item, Item, Item];
  outcome: Outcome;
  /** A second demo. `demo` plays by itself, and `more` is any other part. */
  second?: Item & (Demo | { more: ReactNode });
  faq: { q: string; a: string }[];
  related: PlatformSlug[];
};

export const NO_REAL_RECORDS = "Medical privacy agreements are not yet in place. Use sample or de-identified records only.";
export const REAL_RECORDS = {
  q: "Can Whitlock be used with real medical records?",
  a: "Not at present. The required medical privacy agreements are not yet in place. Until they are, use sample records or records with all patient details removed.",
};
export const SCANS = {
  q: "Does Whitlock read scanned documents?",
  a: "Scanned pages must first be processed with text recognition (OCR) so that they contain readable text.",
};

export const OVERVIEW: PlatformContent = {
  title: "Features: AI for legal research, review and drafting · Whitlock",
  description: "Whitlock helps law firms search matter files, compare contracts, draft documents and work in Word and Outlook, with sources for verification.",
  h1: "One workspace for legal work",
  lede: "Whitlock brings a matter’s documents, analysis and drafts together, so your team can find information, review agreements and prepare work product in one place.",
  demo: <HandOverDemo />,
  moves: [
    { say: "Attach a contract", click: ".r-attach", hold: 1500 },
    { say: "Request a review", click: ".r-up", hold: 2600 },
    { say: "Select the edits", click: ".r-rule:nth-of-type(2) button[aria-pressed='false']", after: ".r-reply", hold: 1700 },
    { say: "Download the redline", click: ".r-go", hold: 3600 },
  ],
  outcome: "answer",
  how: [
    { title: "Add your files", text: "Upload PDFs, Word files, spreadsheets and email to a Vault for the matter." },
    { title: "Ask or run a workflow", text: "Whitlock reads the documents and identifies the relevant passages." },
    { title: "Verify the result", text: "Open the sources, make your edits and download the finished work." },
  ],
  pointsTitle: "Designed for verification and control",
  points: [
    { clip: "ask", title: "Linked sources", text: "Chat answers and review tables link to the supporting passage, so lawyers can verify each point." },
    { clip: "duplicate", title: "Items flagged for review", text: "Whitlock identifies possible duplicates and unsupported facts, and leaves the decision to your team." },
    { clip: "wall", title: "Ethical walls", text: "Restrict access to a matter for any member of the firm, including administrators." },
  ],
  faq: [
    { q: "Are features sold separately?", a: "No. Chat, Vaults, review tables, workflows and the Word add-in are included in every plan. Plans differ in AI usage, storage and sign-in options." },
    { q: "Is our content used to train AI models?", a: "No. Whitlock uses Anthropic’s AI models, and your content is not used to train them. Firms can also connect their own Anthropic key." },
    { q: "Does Whitlock provide legal advice?", a: "No. Whitlock is software that supports legal professionals. Lawyers remain responsible for reviewing its output." },
  ],
  related: [],
};

export const CONTENT: Record<PlatformSlug, PlatformContent> = {
  "matter-intelligence": {
    title: "AI search across your matter files · Whitlock",
    description: "Ask questions across case files and contracts. Whitlock answers from your documents and links each citation to the supporting passage.",
    h1: "Find answers across your matter files",
    lede: "Ask a question in plain English and receive an answer drawn from your documents. Each citation opens the source at the relevant passage.",
    demo: <AskDemo />,
    moves: [
      { say: "Ask a question", click: ".a-next button:nth-of-type(1)", hold: 3400 },
      { say: "Open a source", click: ".a-answer li:nth-child(2) button", hold: 2800 },
      { say: "Ask a follow-up", click: ".a-next button:nth-of-type(2)", hold: 4000 },
    ],
    outcome: "answer",
    how: [
      { title: "Add your files", text: "Upload PDFs, Word files, spreadsheets and email to a Vault for the matter." },
      { title: "Ask a question", text: "Whitlock searches the Vault and identifies the passages that address it." },
      { title: "Verify the answer", text: "Open each citation and read the supporting passage before you rely on it." },
    ],
    pointsTitle: "Answers supported by your documents",
    points: [
      { clip: "ask", title: "Source citations", text: "Select a citation to open the document at the cited page, with the relevant passage highlighted." },
      { clip: "table", title: "Search across documents", text: "Put one question to an entire Vault and compare the answer from each document side by side." },
      { clip: "timeline", title: "Facts and chronology", text: "Extract people, dates and events, and identify the earliest document that shows who knew what." },
      { figure: "lens", title: "Quote verification", text: "Whitlock flags any quotation it cannot locate in the file, so it can be reviewed before use." },
      { figure: "court", title: "Public legal sources", text: "Extend a search to the web, SEC filings, EU law, the US Code and federal regulations. Administrators control which sources are available." },
      { figure: "padlock", title: "Private by default", text: "Threads remain private until shared. Colleagues can open a shared thread only if they have access to the underlying files." },
    ],
    faq: [
      { q: "What is a Vault?", a: "A Vault is a secure folder for a matter. It holds the matter’s files, and you decide who can open it." },
      { q: "How many files can we add?", a: "Individual files can be up to 200 MB and zip archives up to 5 GB. You can add up to 5,000 files at a time, within your plan’s storage limit." },
      { q: "How do we verify an answer?", a: "Open the citations to read the supporting passages. AI output can contain errors, and a lawyer should review it before it is relied on." },
      SCANS,
    ],
    related: ["document-review-matrix", "work-product-drafting", "practice-workflows"],
  },

  "document-review-matrix": {
    title: "AI contract comparison and review tables · Whitlock",
    description: "Review contracts and leases at scale. Whitlock extracts the answer, quote and page from each document into one table, ready to export to Excel.",
    h1: "Compare contracts in a single table",
    lede: "Define the questions that matter and apply them to every document. Whitlock completes the table and records the supporting quote and page for each answer.",
    demo: <MatrixDemo />,
    moves: [
      { say: "Open an answer", click: ".x-demo tbody tr:nth-child(1) td:nth-of-type(2) button" },
      { say: "Verify the row", click: ".x-ok", hold: 1700 },
      { say: "Identify an exception", click: ".x-demo tbody tr:nth-child(3) td:nth-of-type(2) button", hold: 2600 },
      { say: "Flag for review", click: ".x-flag", hold: 2600 },
    ],
    outcome: "table",
    how: [
      { title: "Set up the table", text: "Select the documents and define up to 20 questions." },
      { title: "Extract the answers", text: "Whitlock reads each document and records the answer, the quote and the page." },
      { title: "Verify and export", text: "Mark each document as verified or flagged, then download the table for Excel." },
    ],
    pointsTitle: "Structured review for legal teams",
    points: [
      { clip: "abstract", title: "Up to 20 questions per table", text: "Each question becomes a column. Whitlock can help draft the wording of a question." },
      { clip: "verify", title: "Team review", text: "Assign documents to colleagues, add comments, and mark each document as verified or flagged." },
      { clip: "table", title: "Analysis across the table", text: "Ask questions about the completed table, such as which contracts have no liability cap." },
      { figure: "switches", title: "Defined answer types", text: "Specify a date, an amount, a yes or no, an exact quote, or a choice from your own list." },
      { figure: "clause", title: "Manual corrections", text: "Edit any answer directly. Your version is retained if the table is run again." },
      { figure: "table", title: "Export to Excel or CSV", text: "The Excel file includes a sheet of answers and a sheet of sources, with quotes and page references." },
    ],
    faq: [
      { q: "When should we use a review table?", a: "Review tables suit work in which many documents require the same analysis, such as due diligence, lease portfolios and vendor contracts." },
      { q: "Can a single answer be run again?", a: "Yes. You can rerun one cell or revise one question without changing the rest of the table." },
      { q: "How should the results be checked?", a: "Each answer shows its quote and page. We recommend that a lawyer read high-risk clauses in full." },
    ],
    related: ["matter-intelligence", "practice-workflows", "redlining-and-matter-email"],
  },

  "work-product-drafting": {
    title: "AI legal drafting and court formatting · Whitlock",
    description: "Prepare first drafts from your matter files, check case citations, format documents for court and download them for Word.",
    h1: "Prepare legal documents from your matter files",
    lede: "Turn an answer into a working draft, revise it in the editor, and format it for court or download it for Word.",
    care: "Local court rules vary. Confirm the applicable requirements before filing.",
    demo: <DraftDemo />,
    moves: [
      { say: "Revise the wording", click: ".q-fix[aria-pressed='false']", hold: 2600 },
      { say: "Add a caption", click: ".q-bar div button:nth-of-type(2)", hold: 2600 },
      { say: "Apply California format", click: ".q-bar div button:nth-of-type(3)", hold: 3000 },
      { say: "Download for Word", click: ".q-go" },
    ],
    outcome: "letter",
    how: [
      { title: "Start from your files", text: "Begin with an answer from the matter, or with a term sheet for a new transaction." },
      { title: "Prepare the draft", text: "Whitlock drafts the document from those sources, and you revise it in the editor." },
      { title: "Format and download", text: "Apply court formatting where it is required, then download the document for Word." },
    ],
    pointsTitle: "From first draft to final document",
    points: [
      { clip: "draft", title: "Court formatting", text: "Apply standard court paper or California’s 28-line format. The date and signature are left blank for completion." },
      { clip: "redline", title: "Suggested edits", text: "Request revisions to a contract and download them as tracked changes. Each edit remains your decision." },
      { clip: "closing", title: "Closing checklists", text: "Generate a checklist of the items a purchase agreement requires, with the responsible party and section reference." },
      { figure: "format", title: "Direct editing", text: "Edit the draft on the page. Changes are saved automatically, and the original answer remains in the thread." },
      { figure: "playbook", title: "Clause library", text: "Store approved clauses with guidance on their use, and insert them in Word with the correct party names." },
      { figure: "binder", title: "Deal documents", text: "Draft a purchase agreement, disclosure schedules, an officer’s certificate and a board consent from a term sheet." },
    ],
    second: {
      title: "Verify case citations",
      text: "Whitlock looks up each case cited in a brief and identifies names that do not match and citations it cannot find.",
      demo: <CheckDemo />,
      moves: [
        { say: "Confirmed citation", click: ".c-demo li:nth-child(1) button" },
        { say: "Incorrect name", click: ".c-demo li:nth-child(2) button", hold: 2600 },
        { say: "Citation not found", click: ".c-demo li:nth-child(3) button", hold: 2600 },
      ],
    },
    faq: [
      { q: "Can we use our firm’s standard forms?", a: "Yes. Your firm can designate a standard purchase agreement in the Library, and new document sets will follow it." },
      { q: "What does court formatting not include?", a: "It does not currently cover federal courts in California, tables of contents, tables of authorities, certificates of service or word limits." },
      { q: "Are drafts ready to file?", a: "Drafts require review by a lawyer. Whitlock does not file or send documents." },
    ],
    related: ["redlining-and-matter-email", "matter-intelligence", "practice-workflows"],
  },

  "practice-workflows": {
    title: `${TEMPLATES.length} legal workflows for law firms · Whitlock`,
    description: `Run ${TEMPLATES.length} ready-made legal workflows, from NDA review to deposition summaries, or create workflows that follow your firm’s own process.`,
    h1: "Standardize the work your firm repeats",
    lede: `Workflows apply the same steps to every matter. Whitlock includes ${TEMPLATES.length} ready-made workflows, and each one can be adapted to your firm’s process.`,
    demo: <WorkflowDemo />,
    moves: [
      { say: "Run the workflow", click: ".f-run", hold: 900 },
      { say: "Review admissions", click: ".f-tabs button:nth-of-type(1)", after: ".f-out[data-on]", hold: 2800 },
      { say: "Review follow-ups", click: ".f-tabs button:nth-of-type(2)", hold: 2800 },
    ],
    outcome: "list",
    how: [
      { title: "Choose a workflow", text: "Select a ready-made workflow, or create one by describing the task." },
      { title: "Run the steps", text: "Whitlock applies each step to the document or Vault you select." },
      { title: "Review the result", text: "Confirm the findings against their references before you use them." },
    ],
    pointsTitle: "Your firm’s process, applied consistently",
    points: [
      { clip: "depo", title: "Transparent steps", text: "Every step is written in plain English, so you can review and edit the instructions Whitlock follows." },
      { clip: "build", title: "Custom workflows", text: "Describe a task and Whitlock proposes the steps. Review them, make changes and save the workflow for your firm." },
      { clip: "consent", title: "Analysis across a Vault", text: "Selected workflows read every document in a matter and present the findings in a single table." },
    ],
    second: {
      title: "Workflows by practice area",
      text: "Select a practice area to view the workflows included with every account.",
      more: <Jobs />,
    },
    faq: [
      { q: "Is technical knowledge required?", a: "No. Steps are written as you would brief a colleague, and you can test a workflow while you build it." },
      { q: "Can workflows be shared between firms?", a: "Yes. A workflow can be exported as a file and imported elsewhere. The file contains only the steps, with no firm or matter information." },
      { q: "Are the results final?", a: "Results are first drafts and require review by a lawyer." },
    ],
    related: ["work-product-drafting", "document-review-matrix", "medical-chronologies"],
  },

  "redlining-and-matter-email": {
    title: "AI contract review in Word and Outlook · Whitlock",
    description: "Review contracts against your firm’s playbook in Microsoft Word, apply edits as tracked changes, and save email to the matter from Outlook.",
    h1: "Review contracts against your firm’s standards",
    lede: "Whitlock identifies clauses that depart from your playbook and suggests revised wording. Work in Microsoft Word, with each accepted edit recorded as a tracked change.",
    demo: <WordDemo />,
    moves: [
      { say: "Apply an edit", click: ".d-issue:nth-child(2) .d-yes", hold: 2800 },
      { say: "Dismiss an edit", click: ".d-issue:nth-child(4) .d-do button:nth-of-type(2)", hold: 1700 },
      { say: "Complete the review", click: ".d-issue:nth-child(3) .d-yes", hold: 2800 },
    ],
    outcome: "redline",
    how: [
      { title: "Open the contract", text: "Open the agreement in Microsoft Word and start a review." },
      { title: "Compare with your playbook", text: "Whitlock identifies clauses that depart from the terms your firm accepts." },
      { title: "Apply the edits", text: "Each edit you accept is inserted as a tracked change." },
    ],
    pointsTitle: "Contract review where you already work",
    points: [
      { clip: "redline", title: "Tracked changes", text: "Each edit is inserted as a tracked change, with the reason recorded in a comment." },
      { clip: "email", title: "Matter email", text: "Save a message from Outlook to its matter. Each attachment is stored as a separate file." },
      { clip: "wall", title: "Consistent access controls", text: "Files restricted by an ethical wall remain hidden in Word and Outlook." },
      { figure: "handbook", title: "Firm playbooks", text: "A playbook sets out the terms your firm accepts. Import an existing guide, and Whitlock reports any rule it could not check." },
      { figure: "sieve", title: "Combined review", text: "One review covers playbook compliance, risk and proofreading, with issues listed in order of importance." },
      { figure: "thread", title: "Questions in context", text: "Ask about selected text or the full document, and search a Vault at the same time." },
    ],
    second: {
      title: "Manage matter email in Outlook",
      text: "Save a message to the matter, ask questions about the thread, or prepare a reply for your review.",
      demo: <OutlookDemo />,
      moves: [
        { say: "Save to the matter", click: ".o-go" },
        { say: "Ask about the thread", click: ".o-tabs button:nth-of-type(2)", hold: 2600 },
        { say: "Draft a reply", click: ".o-tabs button:nth-of-type(3)", hold: 2800 },
      ],
    },
    faq: [
      { q: "Which versions of Office are supported?", a: "Word 2021 or later, Microsoft 365 and Word for the web. The Outlook add-in supports Outlook on the web, new and classic Outlook for Windows, and Outlook for Mac." },
      { q: "Can Whitlock send email?", a: "No. The add-in reads the open message and can draft a reply. Only you can send it." },
      { q: "How are the add-ins deployed?", a: "A Microsoft 365 administrator can deploy them across the firm. A Whitlock administrator can also disable them." },
    ],
    related: ["work-product-drafting", "document-review-matrix", "matter-intelligence"],
  },

  "medical-chronologies": {
    title: "AI medical chronologies for personal injury firms · Whitlock",
    description: "Organize medical records into a dated chronology with the provider, quote and page for each visit, and identify gaps in care and missing records.",
    h1: "Build medical chronologies from the records",
    lede: "Whitlock organizes visits, injuries and bills by date. Each entry records the provider, the supporting quote and the page.",
    care: NO_REAL_RECORDS,
    demo: <InjuryDemo />,
    moves: [
      { say: "Open a visit", click: ".i-rows button:nth-of-type(2)", hold: 2800 },
      { say: "Review the MRI", click: ".i-rows button:nth-of-type(3)", hold: 2800 },
      { say: "View missing records", click: ".i-tabs button:nth-of-type(2)", hold: 2600 },
      { say: "Check the reason", click: ".i-miss button:nth-of-type(2)", hold: 2800 },
    ],
    outcome: "timeline",
    how: [
      { title: "Add the records", text: "Upload the medical records and bills for the case." },
      { title: "Extract the visits", text: "Whitlock records the date, provider, quote and page for each visit." },
      { title: "Review the chronology", text: "Check the flagged facts, gaps in care and records that appear to be missing." },
    ],
    pointsTitle: "A complete view of treatment",
    points: [
      { clip: "gap", title: "Gaps in care", text: "Whitlock lists intervals of more than 30 days between visits after the date of injury." },
      { clip: "missing", title: "Missing records", text: "Referrals without a visit, scans without a result and skipped page numbers are listed for follow-up." },
      { clip: "check", title: "Facts flagged for review", text: "A quote, date or amount that does not match the source page is marked until a member of your team reviews it." },
      { figure: "sorter", title: "Record requests", text: "Prepare a request letter for each provider and track outstanding responses. Your team reviews and sends each letter." },
      { figure: "folder", title: "Retained corrections", text: "Facts that you add or edit are preserved when a file is read again." },
      { figure: "calendar", title: "Limitations reminders", text: "Enter the limitations date, and the matter team is reminded 180, 90, 30 and 7 days in advance." },
    ],
    faq: [
      REAL_RECORDS,
      { q: "Does an empty missing-records list mean the file is complete?", a: "No. The list reflects only records mentioned elsewhere in the file. Confirm the full treatment history with your client." },
      { q: "Does Whitlock calculate the limitations date?", a: "No. The rules vary by state and claim type, so a lawyer must determine and enter the date." },
      SCANS,
    ],
    related: ["medical-specials", "settlement-demands", "matter-intelligence"],
  },

  "medical-specials": {
    title: "AI medical billing summaries for injury claims · Whitlock",
    description: "Total medical bills by provider for a personal injury claim. Whitlock flags possible duplicates and links each amount to its source bill.",
    h1: "Summarize medical bills by provider",
    lede: "Whitlock extracts each charge, totals the amounts by provider and links every figure to the bill that supports it.",
    care: NO_REAL_RECORDS,
    demo: <SpecialsDemo />,
    moves: [
      { say: "Open a bill", click: ".i-rows li:nth-child(2) > button", hold: 2400 },
      { say: "Review a duplicate", click: ".i-rows li:nth-child(3) > button", hold: 2600 },
      { say: "Exclude it", click: ".y-out", hold: 3200 },
    ],
    outcome: "bills",
    how: [
      { title: "Add the bills", text: "Upload the bills from each provider." },
      { title: "Extract each charge", text: "Whitlock reads the date, provider and amount, and flags possible duplicates." },
      { title: "Confirm the total", text: "Decide which flagged bills to exclude, then use the total in the demand letter." },
    ],
    pointsTitle: "Accurate, supportable totals",
    points: [
      { clip: "duplicate", title: "Duplicate detection", text: "Bills with the same provider, date and amount are flagged. They remain in the total until your team decides." },
      { clip: "check", title: "Traceable amounts", text: "Open any charge to view the original bill, with the relevant line highlighted." },
      { clip: "demand", title: "Consistent figures", text: "The specials table in the demand letter is calculated from the same bills." },
      { figure: "coins", title: "Subtotals identified", text: "A bill that equals the sum of adjacent charges is marked for review, which helps prevent double counting." },
      { figure: "puzzle", title: "Unmatched bills and visits", text: "Whitlock lists visits without a bill and bills without a corresponding visit record." },
      { figure: "scales", title: "Paid and outstanding amounts", text: "The Medical bills summary workflow produces a table of billed, paid and balance amounts." },
    ],
    faq: [
      REAL_RECORDS,
      { q: "Does the total reflect amounts paid?", a: "No. It reflects amounts billed. The recoverable figure varies by state and should be confirmed by a lawyer." },
      { q: "Is an insurer’s claims list treated as a bill?", a: "No. The provider’s own bill will continue to appear as missing until it is added." },
    ],
    related: ["medical-chronologies", "settlement-demands", "document-review-matrix"],
  },

  "settlement-demands": {
    title: "AI demand letters for personal injury firms · Whitlock",
    description: "Draft personal injury demand letters section by section from the case record, with citations to the supporting documents and a final review.",
    h1: "Draft demand letters from the case record",
    lede: "Whitlock prepares each section from the facts in the file and cites the supporting records. Your team reviews, edits and approves the letter.",
    care: NO_REAL_RECORDS,
    demo: <DemandDemo />,
    moves: [
      { say: "Open a source", click: ".z-letter .i-cite:nth-of-type(2)", hold: 2800 },
      { say: "Complete a detail", click: ".z-fill[aria-pressed='false']", hold: 2400 },
      { say: "Approve the section", click: ".x-ok", hold: 2800 },
    ],
    outcome: "letter",
    how: [
      { title: "Start from the case record", text: "The letter draws on the facts, visits and bills already in the case." },
      { title: "Draft each section", text: "Whitlock prepares five sections and cites the supporting records." },
      { title: "Review and approve", text: "Complete the items marked [CONFIRM], approve each section and download the letter." },
    ],
    pointsTitle: "A structured drafting process",
    points: [
      { clip: "demand", title: "Cited support", text: "Select a citation to view the quoted passage. The original wording is preserved if the file later changes." },
      { clip: "confirm", title: "Missing details identified", text: "Where the record is silent, the draft includes a note such as [CONFIRM: wage loss] for your team to complete." },
      { clip: "check", title: "Pre-send review", text: "A final check lists every item that still requires attention before the letter is sent." },
      { figure: "stack", title: "Five standard sections", text: "The letter covers liability, treatment, medical specials, pain and suffering, and the demand." },
      { figure: "branches", title: "Controlled revisions", text: "Request a shorter or more persuasive version, or describe a specific change. Any revision can be undone." },
      { figure: "severed", title: "Two download formats", text: "Download a cited version with a list of sources for your file, or a clean copy to send." },
    ],
    faq: [
      REAL_RECORDS,
      { q: "Does Whitlock determine the settlement amount?", a: "No. Whitlock totals the bills and prepares the wording. A lawyer determines the value of the claim." },
      { q: "Can colleagues work on the same letter?", a: "Yes. If two people edit the same section, the second is notified and their text is retained." },
    ],
    related: ["medical-chronologies", "medical-specials", "work-product-drafting"],
  },
};
