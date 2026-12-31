import type { AreaSlug } from "@/lib/practice-areas";
import { PRIVATE, type AreaBrief, type Brief } from "./brief";
import { NO_REAL_RECORDS, REAL_RECORDS, SCANS } from "./pages";

export const AREA_CONTENT: Record<AreaSlug, AreaBrief> = {
  "personal-injury": {
    title: "AI for personal injury law firms · Whitlock",
    description: "Whitlock helps personal injury firms organize medical records, add up medical bills and draft demand letters.",
    h1: "Go from medical records to demand letter with real sources",
    lede: "Whitlock builds the chronology, adds up the bills and drafts the demand, with the record behind each statement.",
    care: NO_REAL_RECORDS,
    doesTitle: "The case file, worked up",
    does: [
      { clip: "gap", title: "Every visit in order, and every gap", text: "Whitlock turns the records into a dated chronology and marks each break in care of more than 30 days. Select a visit to open its page." },
      { clip: "duplicate", title: "A specials total you can support", text: "Charges are added up by provider, and each one opens its bill. Possible duplicates are marked for you to keep or leave out." },
      { clip: "confirm", title: "A demand letter that shows what is missing", text: "Whitlock writes the letter from the case and cites the records. Where the file does not say, it leaves a note for you to confirm." },
    ],
    steps: "From case file to demand letter in three steps",
    how: [
      { title: "Add the case file", text: "Upload the accident report, medical records and bills." },
      { title: "Check what is marked", text: "Look at the gaps in care, possible duplicates and missing records." },
      { title: "Approve the demand", text: "Edit each section, then download a clean copy to send." },
    ],
    faq: [
      REAL_RECORDS,
      { q: "Can defense firms use Whitlock?", a: "Yes. The tools were designed for plaintiff work, but the timeline and billing totals also help a defense team assess a claim." },
      SCANS,
    ],
    also: ["medical-chronologies", "medical-specials", "settlement-demands"],
  },

  litigation: {
    title: "AI for litigation teams · Whitlock",
    description: "Whitlock helps litigation teams build case chronologies, summarize depositions and draft discovery responses.",
    h1: "Know what happened, who said it and where to find it",
    lede: "Whitlock builds the chronology, summarizes depositions and drafts discovery responses from the case file.",
    doesTitle: "From the case file to the next filing",
    does: [
      { clip: "timeline", title: "Find out who knew what, and when", text: "Whitlock reads every document into one timeline. Ask when someone learned a fact, and it points to the earliest document that shows it." },
      { clip: "depo", title: "Admissions by page and line", text: "Get the testimony by topic, with the key admissions in the witness’s own words. Select one and the transcript opens at that line." },
      { clip: "objection", title: "A draft response to every request", text: "Whitlock drafts the answer, suggests the objections and explains each one. You decide what stays, and what to serve." },
    ],
    steps: "From case file to checked facts in three steps",
    how: [
      { title: "Add the case file", text: "Upload pleadings, emails, reports and transcripts." },
      { title: "Get the facts in order", text: "Whitlock finds the people, dates and events, with the page behind each one." },
      { title: "Draft from the facts", text: "Turn them into a response, an outline or a motion." },
    ],
    faq: [
      { q: "Does Whitlock decide which objections to raise?", a: "No. It suggests objections and explains why each may apply. The lawyer decides." },
      { q: "Can we rely on the deadlines it suggests?", a: "Confirm each one first. Suggested deadlines are marked for a lawyer to check against the court’s rules." },
      PRIVATE,
    ],
  },

  corporate: {
    title: "AI for corporate and M&A lawyers · Whitlock",
    description: "Whitlock helps corporate lawyers review contracts, run due diligence and manage closings.",
    h1: "Read the data room, fix the contracts and close the deal",
    lede: "Whitlock ranks the issues, finds the contracts that need consent and writes the edits as tracked changes.",
    doesTitle: "From the data room to closing",
    does: [
      { clip: "risk", title: "The deal problems at the top", text: "Whitlock reads every file and rates each issue high, medium or low. Open an issue to read the clause that caused it." },
      { clip: "redline", title: "Your playbook, applied in Word", text: "Whitlock finds the clauses that break your firm’s rules and rewrites them. Each edit goes in as a tracked change, with the reason beside it." },
      { clip: "closing", title: "A closing checklist read from the agreement", text: "Every document, consent and payment the agreement requires is on one list. Each item shows who is responsible and which section calls for it." },
    ],
    steps: "From data room to closing in three steps",
    how: [
      { title: "Add the data room", text: "Upload the folder or one zip file." },
      { title: "Start with the risks", text: "The most serious issues come first, each with its document." },
      { title: "Close from one list", text: "Track each signature, consent and payment until it is done." },
    ],
    faq: [
      { q: "Can Whitlock review for either side?", a: "Yes. You can change the instructions to represent the other side and save that version." },
      { q: "Will it find every risk?", a: "No automated review is complete. Read the key contracts in full before you rely on the result." },
      PRIVATE,
    ],
  },

  "real-estate": {
    title: "AI for real estate lawyers · Whitlock",
    description: "Whitlock helps real estate lawyers summarize leases, compare a whole portfolio and keep track of key dates.",
    h1: "Abstract every lease and get a reminder before each date",
    lede: "Whitlock puts the key terms on one page, compares the whole portfolio and reminds you before each date.",
    doesTitle: "Every lease, under control",
    does: [
      { clip: "abstract", title: "The lease on one page", text: "Rent, options, repairs and unusual clauses, each linked to its clause. If something is missing from the lease, the abstract says so." },
      { clip: "table", title: "Compare the whole portfolio", text: "Which leases can end early? Who pays for repairs? Ask once and read the answer for every property, with its quote." },
      { clip: "reminder", title: "A reminder before every deadline", text: "Your team hears from Whitlock 90, 30 and 7 days before each renewal and notice date. The clause behind the date is one click away." },
    ],
    steps: "From lease to key terms in three steps",
    how: [
      { title: "Add the leases", text: "Upload each one with its amendments." },
      { title: "Check the terms", text: "Open the clause behind the rent, the options and the dates." },
      { title: "Track the dates", text: "Turn on reminders for the renewal and notice dates that matter." },
    ],
    faq: [
      { q: "Can we rely on the dates?", a: "Check each date against the lease and its amendments first. Unclear dates are marked for review." },
      { q: "Can we use our own summary format?", a: "Yes. Choose the terms you want, then save the format for your firm." },
      PRIVATE,
    ],
    also: ["document-review-matrix", "redlining-and-matter-email"],
  },

  employment: {
    title: "AI for employment lawyers · Whitlock",
    description: "Whitlock helps employment lawyers review agreements by state, respond to severance offers and keep sensitive files private.",
    h1: "Review agreements and severance offers for the right state",
    lede: "Whitlock marks the terms that may not hold up where the employee works, then drafts the edits or the reply.",
    doesTitle: "From the document to your response",
    does: [
      { clip: "flags", title: "Terms that may not hold up", text: "Non-competes, ownership of personal projects and release terms are read for the state you name. A lawyer confirms each point of law." },
      { clip: "reply", title: "A severance reply, already drafted", text: "Whitlock writes the email that asks for a narrower release and more time. Each request opens the clause it answers." },
      { clip: "wall-pay", title: "Pay and complaints stay private", text: "Choose who can open sensitive files. Everyone else in the firm is blocked, including administrators." },
    ],
    steps: "From document to response in three steps",
    how: [
      { title: "Add the document", text: "Upload it and say where the employee works." },
      { title: "Read the concerns", text: "The terms that need attention are marked, each with its clause." },
      { title: "Send your response", text: "Edit the suggested wording or the draft reply, and send it yourself." },
    ],
    faq: [
      { q: "Is the legal information current?", a: "It may not be. Employment law changes often, so points of law are marked for a lawyer to confirm." },
      { q: "Can we use it for employers and employees?", a: "Yes. The severance review is written for the employee, and you can change it for the employer." },
      { q: "Can Whitlock review a handbook?", a: "Yes. It compares the handbook with a new rule, shows what is missing and suggests wording." },
    ],
    also: ["redlining-and-matter-email"],
  },
};

/** The page that leads to all of them. */
export const AREAS_OVERVIEW: Brief = {
  title: "AI for law firms by practice area · Whitlock",
  description: "See what Whitlock does for personal injury, litigation, corporate, real estate and employment lawyers.",
  h1: "See the finished work for your practice",
  lede: "Choose your practice to see the documents Whitlock reads, the work it prepares and the source behind each point.",
  steps: "From documents to checked findings in three steps",
  how: [
    { title: "Add your files", text: "Upload the documents for one matter to start." },
    { title: "Pick the job", text: "Run a ready-made workflow for your practice, or ask your own question." },
    { title: "Check the source", text: "Open the page behind each finding before you use it." },
  ],
  faq: [
    { q: "What if our practice area is not listed?", a: "Search, review tables and drafting work for any practice area. You can also create your own workflows." },
    { q: "Does each practice area cost extra?", a: "No. All of them are included in every plan." },
    PRIVATE,
  ],
};
