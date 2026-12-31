import type { ReactNode } from "react";
import { Jobs } from "@/components/home/Jobs";
import type { PlatformSlug } from "@/lib/platform";
import { TEMPLATES } from "@/lib/templates";
import type { FigureName } from "@/lib/hairline/figures";
import type { ProofName } from "./proofs";

type Item = { title: string; text: string };
/** A point has a window with a finding and its document, or a line drawing above its text. */
type Point = Item & ({ clip: ProofName; figure?: never } | { figure: FigureName; clip?: never });

export type PlatformContent = {
  /** The page's name in search results and browser tabs. */
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** Something people need to know before they rely on this. */
  care?: string;
  pointsTitle: string;
  points: Point[];
  /** The heading above the three steps. */
  steps: string;
  how: [Item, Item, Item];
  /** Another part of the page, such as a list of workflows. */
  second?: Item & { more: ReactNode };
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
  h1: "Ask, review and draft from your own files",
  lede: "Whitlock is the AI workspace where law firms read, review and draft. Chat answers and review tables link to the exact passage.",
  steps: "From matter files to finished work in three steps",
  how: [
    { title: "Add your files", text: "Drop in PDFs, Word files, spreadsheets, email or a whole zip. Each matter gets its own Vault." },
    { title: "Give Whitlock the work", text: "Ask a question, compare every contract, or run a ready-made workflow such as an NDA review." },
    { title: "Check and export", text: "Open the quote behind a point, correct what you want, then download it for Word or Excel." },
  ],
  pointsTitle: "Built for real legal work",
  points: [
    { clip: "ask", title: "Answers that open the exact page", text: "Ask about a contract, a transcript or the whole matter. Select a citation and the document opens at that page, with the words highlighted." },
    { clip: "table", title: "One question, answered for every contract", text: "Ask up to 20 questions of a whole folder at once. Every answer sits in a table with its quote and page, ready for Excel." },
    { clip: "redline", title: "Your firm’s rules, applied to their draft", text: "Import the playbook you already use. Whitlock finds the clauses that break it and writes the edit as a tracked change in Word." },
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
    h1: "Ask your case files anything and see the page behind the answer",
    lede: "Whitlock reads the whole matter and answers in plain English. Select a citation to open the document at the exact words.",
    steps: "From question to source in three steps",
    how: [
      { title: "Add your files", text: "Drop in PDFs, Word files, spreadsheets, email or a whole zip, up to 5,000 files at a time." },
      { title: "Ask in plain English", text: "Write the question as you would to a colleague. Whitlock finds the passages that answer it." },
      { title: "Open the proof", text: "Select a citation to read the original words on the original page." },
    ],
    pointsTitle: "Answers from your files, with the proof attached",
    points: [
      { clip: "ask", title: "Answers that open the exact page", text: "Every citation takes you to the page it came from, with the passage highlighted. A quote that cannot be found in the file is flagged before you rely on it." },
      { clip: "timeline", title: "A timeline built from every document", text: "Whitlock pulls the people, dates and events out of emails, reports and transcripts, and puts them in order. Each event opens its source." },
      { clip: "conflict", title: "Find out who knew what, and when", text: "Ask when someone first learned a fact. Whitlock points to the earliest document that shows it, and you can compare it with what they said later." },
      { figure: "lens", title: "Quote verification", text: "A quotation that Whitlock cannot locate in the file is flagged, so your team can review it before use." },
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
    h1: "Review a folder of contracts in one table, with every answer quoted",
    lede: "Write your questions once. Whitlock answers each one for every document, with the exact quote and page in the cell.",
    steps: "From documents to one table in three steps",
    how: [
      { title: "Choose the documents", text: "Pick a folder of leases, loans, NDAs or supplier contracts from the matter." },
      { title: "Write your questions", text: "Ask up to 20. Whitlock can help you word them and set the answer type, such as a date or a yes or no." },
      { title: "Check and export", text: "Open any cell to see its quote, then download the table and its sources for Excel." },
    ],
    pointsTitle: "Read a hundred contracts as one table",
    points: [
      { clip: "table", title: "Each cell keeps its quote and page", text: "Select an answer to open the contract at the clause it came from. If you correct a cell by hand, your version stays when the table runs again." },
      { clip: "verify", title: "Split the review across your team", text: "Assign documents to colleagues, leave comments, and mark each one as verified or flagged. Everyone can see what is left to check." },
      { clip: "debt", title: "Then question the table itself", text: "Ask which contracts have no liability cap, or which loan has the lowest limit. Whitlock answers from the finished table." },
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
    h1: "Draft legal documents from the facts in your files",
    lede: "Start with a motion, a letter or a full set of deal documents. Whitlock writes from your matter, and you edit on the page.",
    care: "Local court rules vary. Confirm the applicable requirements before filing.",
    steps: "From matter file to finished draft in three steps",
    how: [
      { title: "Pick your starting point", text: "Use an answer from the matter, a set of facts, or a term sheet for a new deal." },
      { title: "Edit on the page", text: "Whitlock writes the first draft. Change it yourself, or ask for a revision." },
      { title: "Download it finished", text: "Take it to Word, or format it for court with the caption and signature block in place." },
    ],
    pointsTitle: "From your files to a finished document",
    points: [
      { clip: "draft", title: "Drafts that begin with your facts", text: "Whitlock writes from the testimony, records and contracts in the matter, so you begin with the facts of this case. Open a source to check it as you edit." },
      { clip: "court-response", title: "Court paper without the formatting work", text: "Choose standard court paper or California’s 28-line format. Whitlock adds the caption, page numbers and signature block, and leaves the date and signature to you." },
      { clip: "closing", title: "The closing checklist, read from the agreement", text: "Whitlock lists the documents, consents and payments a purchase agreement requires. Each item shows who is responsible and the section that calls for it." },
      { figure: "format", title: "Direct editing", text: "Edit the draft on the page. Changes are saved automatically, and the original answer remains in the thread." },
      { figure: "playbook", title: "Clause library", text: "Store approved clauses with guidance on their use, and insert them in Word with the correct party names." },
      { figure: "binder", title: "Deal documents", text: "Draft a purchase agreement, disclosure schedules, an officer’s certificate and a board consent from a term sheet." },
    ],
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
    h1: `${TEMPLATES.length} ready-made legal workflows, and any you write yourself`,
    lede: "Pick a workflow, choose the file and get the finished review. Or describe your own process and run it the same way every time.",
    steps: "From task to result in three steps",
    how: [
      { title: "Pick a workflow", text: `Choose from ${TEMPLATES.length}, including NDA reviews, deposition summaries and lease abstracts.` },
      { title: "Choose the file", text: "Run it on one document. Some workflows read a whole Vault at once." },
      { title: "Check the result", text: "Read the findings beside the documents, then download the result for Word." },
    ],
    pointsTitle: "Your best process, saved and ready to run",
    points: [
      { clip: "build", title: "Describe the job and get the steps", text: "Write what you do now in a sentence or two. Whitlock turns it into steps you can edit, save and share with the whole firm." },
      { clip: "nda-steps", title: "See every instruction it follows", text: "Each step is written in plain English, so there is nothing hidden. Change a step to match how your firm works, up to 10 steps in all." },
      { clip: "consent", title: "Run one job across the whole data room", text: "Check every contract for change-of-control terms in one run. The results come back as one list, with the clause behind each finding." },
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
    h1: "Check any contract against your playbook, inside Word",
    lede: "Whitlock finds the clauses that break your firm’s rules and writes the edits as tracked changes, with the reason beside each one.",
    steps: "From contract to tracked changes in three steps",
    how: [
      { title: "Open the contract in Word", text: "Whitlock sits beside the document, so you never leave it." },
      { title: "Check it against your playbook", text: "Every rule is checked. If Whitlock cannot check one, it tells you which." },
      { title: "Accept the edits", text: "Each edit you accept goes in as a tracked change, with a comment that explains it." },
    ],
    pointsTitle: "Built into Word and Outlook",
    points: [
      { clip: "redline", title: "Edits you can send straight back", text: "Whitlock rewrites the clause to meet your standard and tracks the change in Word. You accept or reject each one, and the other side sees a normal redline." },
      { clip: "email", title: "File the email while you read it", text: "Save a message from Outlook to its matter in one step. The attachments are saved too, so you can ask questions about them right away." },
      { clip: "wall", title: "Ethical walls that follow the file", text: "Someone blocked from a matter cannot see its files in Whitlock, Word or Outlook. That includes the firm’s administrators." },
      { figure: "handbook", title: "Firm playbooks", text: "A playbook sets out the terms your firm accepts. Import an existing guide, and Whitlock reports any rule it could not check." },
      { figure: "sieve", title: "Combined review", text: "One review covers playbook compliance, risk and proofreading, with issues listed in order of importance." },
      { figure: "thread", title: "Questions in context", text: "Ask about selected text or the full document, and search a Vault at the same time." },
    ],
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
    h1: "Turn medical records into a chronology with every visit sourced",
    lede: "Whitlock puts visits, injuries and bills in date order, shows what is missing, and links each line to its page.",
    care: NO_REAL_RECORDS,
    steps: "From records to chronology in three steps",
    how: [
      { title: "Add the records", text: "Upload the records and bills for the case. They stay in the case’s own Vault." },
      { title: "Get the chronology", text: "Whitlock lists each visit with its date, provider, quote and page." },
      { title: "Check what is marked", text: "Work through the gaps, missing records and facts that need a second look." },
    ],
    pointsTitle: "See the whole course of treatment",
    points: [
      { clip: "gap", title: "Find the gaps before the adjuster does", text: "Any break in care of more than 30 days is marked in the timeline. You see it early, while there is still time to ask your client why." },
      { clip: "missing", title: "Know which records you do not have", text: "A referral with no visit, a scan with no result, a page that was skipped. Whitlock lists each one and drafts the letter that asks for it." },
      { clip: "check", title: "Facts that do not match are marked", text: "If a date, an amount or a quote does not match the page, Whitlock marks it. You fix it once, and your correction stays." },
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
    h1: "Add up medical bills with every charge linked to its statement",
    lede: "Whitlock totals the charges by provider and marks possible duplicates, so you can support the number in your demand.",
    care: NO_REAL_RECORDS,
    steps: "From bills to a confirmed total in three steps",
    how: [
      { title: "Add the bills", text: "Upload the statements from each provider in the case." },
      { title: "Get the total", text: "Whitlock reads the date, provider and amount of each charge, then adds them up." },
      { title: "Settle the marked bills", text: "Choose what to leave out. Your confirmed total goes into the demand letter." },
    ],
    pointsTitle: "A total you can defend",
    points: [
      { clip: "duplicate", title: "Catch the bill that was counted twice", text: "Two charges with the same provider, date and amount are marked side by side. Both stay in the total until you decide." },
      { clip: "check", title: "Open the statement behind any amount", text: "Select a charge to see the original line on the original bill. If the amount does not match, it is already marked for you." },
      { clip: "demand", title: "The same number in the demand letter", text: "The specials table in the letter is built from these bills. There is no second spreadsheet to keep in step." },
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
    h1: "Draft demand letters with a record behind every statement",
    lede: "Whitlock writes liability, treatment, specials and damages from the case file. You edit each section and approve it.",
    care: NO_REAL_RECORDS,
    steps: "From case record to demand letter in three steps",
    how: [
      { title: "Start from the case", text: "The letter uses the facts, visits and bills you have already checked." },
      { title: "Get five drafted sections", text: "Whitlock writes each one and cites the record behind it." },
      { title: "Approve and download", text: "Take a clean copy to send, and a cited copy for your file." },
    ],
    pointsTitle: "A demand built on the record",
    points: [
      { clip: "demand", title: "Each statement opens its record", text: "Select a sentence to see the visit, scan or bill that supports it. When the adjuster asks where a number came from, you have the page." },
      { clip: "confirm", title: "Missing details are marked for you", text: "Where the file does not say, Whitlock leaves a note such as [CONFIRM: wage loss] for you to fill in." },
      { clip: "check", title: "A last check before it goes out", text: "Whitlock lists everything still open, including marked facts and sections nobody has approved. You clear the list, then send the letter." },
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
