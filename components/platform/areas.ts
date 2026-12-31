import type { AreaSlug } from "@/lib/practice-areas";
import { PRIVATE, type AreaBrief, type Brief } from "./brief";
import { NO_REAL_RECORDS, REAL_RECORDS, SCANS } from "./pages";

export const AREA_CONTENT: Record<AreaSlug, AreaBrief> = {
  "personal-injury": {
    title: "AI for personal injury law firms · Whitlock",
    description: "Whitlock helps personal injury firms organize medical records, add up medical bills and draft demand letters.",
    h1: "AI for personal injury firms",
    lede: "Whitlock organizes the medical records, adds up the bills and drafts the demand letter. Your team reviews and approves it.",
    care: NO_REAL_RECORDS,
    does: [
      { clip: "gap", title: "Build the treatment timeline", text: "See every visit in date order, with gaps in treatment marked." },
      { clip: "duplicate", title: "Add up the medical bills", text: "Get a total for each provider, with possible duplicate charges marked." },
      { clip: "confirm", title: "Draft the demand letter", text: "Begin with a first draft built from the records, then edit and approve it." },
    ],
    steps: "From case file to demand letter in three steps",
    how: [
      { title: "Add the case file", text: "Upload the accident report, records and bills." },
      { title: "Whitlock reads it", text: "Visits, injuries and bills are put in order." },
      { title: "Review the draft", text: "Check the demand letter against its sources." },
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
    h1: "AI for litigation teams",
    lede: "Whitlock builds the case chronology, summarizes depositions and drafts discovery responses, with sources your team can check.",
    does: [
      { clip: "timeline", title: "Build a case chronology", text: "See the key events from all your documents in one timeline." },
      { clip: "depo", title: "Summarize depositions", text: "Read the testimony by topic, with key admissions and where to find them." },
      { clip: "objection", title: "Draft discovery responses", text: "Get a draft response to each request, with suggested objections." },
    ],
    steps: "From case file to checked facts in three steps",
    how: [
      { title: "Add the case file", text: "Upload pleadings, emails and transcripts." },
      { title: "Whitlock reads it", text: "People, dates and events are identified." },
      { title: "Review the result", text: "Check each point against its source." },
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
    h1: "AI for corporate and M&A lawyers",
    lede: "Whitlock reviews contracts, finds risks in a data room and tracks what is left to close. The judgment stays with your deal team.",
    does: [
      { clip: "redline", title: "Review contracts", text: "See the main risks and apply suggested wording in Word." },
      { clip: "risk", title: "Run due diligence", text: "See the issues in a data room, ranked by risk, and decide where to look first." },
      { clip: "closing", title: "Manage the closing", text: "Track signatures, consents and filings on one checklist." },
    ],
    steps: "From data room to closing in three steps",
    how: [
      { title: "Add the data room", text: "Upload a folder or a zip file." },
      { title: "Whitlock reads it", text: "Risks and required consents are identified." },
      { title: "Close the deal", text: "Work through one list of open items." },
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
    h1: "AI for real estate lawyers",
    lede: "Whitlock summarizes leases, compares a whole portfolio and reminds your team before each key date.",
    does: [
      { clip: "abstract", title: "Summarize a lease", text: "See rent, options, repairs and unusual clauses on one page." },
      { clip: "table", title: "Compare a portfolio", text: "Ask the same questions of every lease and see the answers in one table." },
      { clip: "reminder", title: "Track key dates", text: "Your team is reminded 90, 30 and 7 days before the dates in the leases you track." },
    ],
    steps: "From lease to key terms in three steps",
    how: [
      { title: "Add the leases", text: "Upload each lease with its amendments." },
      { title: "Whitlock reads them", text: "Terms and dates are identified." },
      { title: "Review the summary", text: "Check each term against the lease." },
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
    h1: "AI for employment lawyers",
    lede: "Whitlock reviews employment agreements and severance offers, suggests changes and drafts the reply for a lawyer to approve.",
    does: [
      { clip: "flags", title: "Review agreements", text: "See which terms may not be enforceable where the employee works." },
      { clip: "reply", title: "Respond to severance offers", text: "See the main concerns and start from a draft reply to the employer." },
      { clip: "wall-pay", title: "Keep sensitive files private", text: "Choose who can open files about pay, health or complaints." },
    ],
    steps: "From document to response in three steps",
    how: [
      { title: "Add the document", text: "Upload it and say where the employee works." },
      { title: "Whitlock reads it", text: "Terms of concern are marked." },
      { title: "Send your response", text: "Edit the suggested wording or the draft reply." },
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
  h1: "Whitlock by practice area",
  lede: "Every practice has its own documents and its own demands. Choose yours to see how Whitlock supports the work.",
  steps: "From documents to checked findings in three steps",
  how: [
    { title: "Add your documents", text: "Upload the files for the matter." },
    { title: "Choose a task", text: "Pick one of the ready-made workflows." },
    { title: "Review the result", text: "Check each finding against its source." },
  ],
  faq: [
    { q: "What if our practice area is not listed?", a: "Search, review tables and drafting work for any practice area. You can also create your own workflows." },
    { q: "Does each practice area cost extra?", a: "No. All of them are included in every plan." },
    PRIVATE,
  ],
};
