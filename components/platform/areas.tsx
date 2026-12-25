import type { Move } from "@/components/home/demos/Guide";
import { TableDemo } from "@/components/home/demos/TableDemo";
import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";
import type { AreaSlug } from "@/lib/practice-areas";
import { PRIVATE, type AreaBrief, type Brief } from "./brief";
import { AreaDemo } from "./demos/AreaDemo";
import { NO_REAL_RECORDS, REAL_RECORDS, SCANS } from "./pages";

const ACCIDENT: Job = {
  file: "Crash report: Reyes",
  steps: ["Report summary", "Liability facts"],
  result: [
    { name: "Supporting facts", rows: [["The other driver was cited for running a red light", "p. 2"], ["A witness saw the light change first", "p. 3"]] },
    { name: "Adverse facts", rows: [["Wet road and fading light at the time of the crash", "p. 1"], ["Our client stated at the scene that she “felt fine”", "p. 4"]] },
    { name: "Follow-ups", rows: [["Contact the witness at the bus stop", "p. 3"], ["Request the traffic camera video from the city", "p. 2"]] },
  ],
};

export const CHRONOLOGY: Job = {
  file: "Marsh case files",
  steps: ["Events by document", "Chronology"],
  result: [
    { name: "Chronology", rows: [["Jan 8: the driver reports soft brakes", "Repair log, p. 2"], ["Jan 9: the manager defers the repair", "Email, p. 1"], ["Jan 12: the crash on Mill Road", "Police report, p. 1"]] },
    { name: "Conflicts", rows: [["The repair log records Jan 8, and the driver testified to Jan 10", "Deposition, 23:4"], ["The police report records 6:10 p.m., and the 911 log records 5:50", "Police report, p. 1"]] },
  ],
};

export const CONSENTS: Job = {
  file: "Orbit data room",
  steps: ["Clause search", "Consent table"],
  result: [
    { name: "Consent needed", rows: [["Harbor supply: a merger counts as an assignment", "§ 14.2"], ["Calder software: written consent before a sale", "§ 9.1"]] },
    { name: "Unclear", rows: [["Pine Rd services: restricts assignment and is silent on a sale", "§ 11"]] },
  ],
};

const RENEWALS: Job = {
  file: "Harbor leases",
  steps: ["Dates by lease", "Deadline calendar"],
  result: [
    { name: "Deadlines", rows: [["88 Mill Rd: renewal notice due Mar 31, 2027", "§ 4.1"], ["12 Harbor St: renewal notice due Jul 4, 2029", "§ 3.2"]] },
    { name: "To verify", rows: [["Unit 4, Dock Ln: requires “reasonable notice” with no fixed date", "§ 5.1"]] },
  ],
};

export const AGREEMENT: Job = {
  file: "Employment agreement: Cole",
  steps: ["Key terms", "Enforceability flags"],
  result: [
    { name: "Flags", rows: [["Two-year non-compete with no geographic limit [VERIFY]", "§ 8"], ["Assignment covers ideas developed in personal time [VERIFY]", "§ 10"]] },
    { name: "Key terms", rows: [["Salary of $142,000, with a discretionary bonus", "§ 3"], ["Either party may terminate on 30 days’ notice", "§ 6"]] },
  ],
};

export const SEVERANCE: Job = {
  file: "Severance offer: Cole",
  steps: ["Terms and red flags", "Reply to employer"],
  result: [
    { name: "Concerns", rows: [["The release covers claims that arise after signing", "§ 4"], ["Payment is due 60 days after signing", "§ 2"]] },
    { name: "Reply", rows: [["“We request that the release be limited to claims arising before the signing date.”", ""], ["“We also request payment within 14 days.”", ""]] },
  ],
};

/** Run the workflow, then open each part of the result. */
export const runMoves = (...tabs: string[]): Move[] => [
  { say: "Run the workflow", click: ".f-run", hold: 900 },
  ...tabs.map((say, i) => ({ say, click: `.f-tabs button:nth-of-type(${i + 1})`, after: ".f-out[data-on]", hold: 2800 })),
];

export const AREA_CONTENT: Record<AreaSlug, AreaBrief> = {
  "personal-injury": {
    title: "AI for personal injury law firms · Whitlock",
    description: "Whitlock helps personal injury firms organize medical records, add up medical bills and draft demand letters.",
    h1: "AI for personal injury firms",
    lede: "Whitlock organizes the medical records, adds up the bills and drafts the demand letter.",
    care: NO_REAL_RECORDS,
    demo: <WorkflowDemo job={ACCIDENT} />,
    moves: runMoves("Supporting facts", "Adverse facts", "Follow-up actions"),
    does: [
      { clip: "gap", title: "Build the treatment timeline", text: "See every visit in date order, with gaps in treatment marked." },
      { clip: "duplicate", title: "Add up the medical bills", text: "Get a total for each provider, with possible duplicate charges marked." },
      { clip: "confirm", title: "Draft the demand letter", text: "Start from a first draft based on the records, then edit and approve it." },
    ],
    outcome: "timeline",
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
    photo: "doctor",
    also: ["medical-chronologies", "medical-specials", "settlement-demands"],
  },

  litigation: {
    title: "AI for litigation teams · Whitlock",
    description: "Whitlock helps litigation teams build case chronologies, summarize depositions and draft discovery responses.",
    h1: "AI for litigation teams",
    lede: "Whitlock builds the case chronology, summarizes depositions and drafts discovery responses.",
    demo: <WorkflowDemo job={CHRONOLOGY} />,
    moves: runMoves("Review the chronology", "Review conflicts"),
    does: [
      { clip: "timeline", title: "Build a case chronology", text: "See the key events from all your documents in one timeline." },
      { clip: "depo", title: "Summarize depositions", text: "Read the testimony by topic, with key admissions and where to find them." },
      { clip: "objection", title: "Draft discovery responses", text: "Get a draft response to each request, with suggested objections." },
    ],
    outcome: "timeline",
    how: [
      { title: "Add the case file", text: "Upload pleadings, emails and transcripts." },
      { title: "Whitlock reads it", text: "People, dates and events are pulled out." },
      { title: "Review the result", text: "Check each point against its source." },
    ],
    faq: [
      { q: "Does Whitlock decide which objections to raise?", a: "No. It suggests objections and explains why each may apply. The lawyer decides." },
      { q: "Can we rely on the deadlines it suggests?", a: "Confirm each one first. Suggested deadlines are marked for a lawyer to check against the court’s rules." },
      PRIVATE,
    ],
    photo: "stone",
  },

  corporate: {
    title: "AI for corporate and M&A lawyers · Whitlock",
    description: "Whitlock helps corporate lawyers review contracts, run due diligence and manage closings.",
    h1: "AI for corporate and M&A lawyers",
    lede: "Whitlock reviews contracts, finds the risks in a data room and tracks what is left to close.",
    demo: <WorkflowDemo job={CONSENTS} />,
    moves: runMoves("Required consents", "Unclear provisions"),
    does: [
      { clip: "redline", title: "Review contracts", text: "See the main risks and apply suggested wording in Word." },
      { clip: "risk", title: "Run due diligence", text: "Get the issues in a data room, ranked by risk." },
      { clip: "closing", title: "Manage the closing", text: "Track signatures, consents and filings on one checklist." },
    ],
    outcome: "table",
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
    photo: "drafting",
  },

  "real-estate": {
    title: "AI for real estate lawyers · Whitlock",
    description: "Whitlock helps real estate lawyers summarize leases, compare a whole portfolio and keep track of key dates.",
    h1: "AI for real estate lawyers",
    lede: "Whitlock summarizes leases, compares a whole portfolio and reminds your team of key dates.",
    demo: <TableDemo />,
    moves: [
      { say: "Compare the leases", click: ".r-up", hold: 1500 },
      { say: "Open a source", click: ".t-turn:nth-child(1) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(1)[data-done]", hold: 2600 },
      { say: "Ask a follow-up", click: ".r-up", hold: 1500 },
      { say: "Verify the answer", click: ".t-turn:nth-child(2) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(2)[data-done]", hold: 2600 },
    ],
    does: [
      { clip: "abstract", title: "Summarize a lease", text: "See rent, options, repairs and unusual clauses on one page." },
      { clip: "table", title: "Compare a portfolio", text: "Ask the same questions of every lease and see the answers in one table." },
      { clip: "reminder", title: "Track key dates", text: "Your team is reminded before the key dates in the leases you track." },
    ],
    outcome: "table",
    how: [
      { title: "Add the leases", text: "Upload each lease with its amendments." },
      { title: "Whitlock reads them", text: "Terms and dates are pulled out." },
      { title: "Review the summary", text: "Check each term against the lease." },
    ],
    faq: [
      { q: "Can we rely on the dates?", a: "Check each date against the lease and its amendments first. Unclear dates are marked for review." },
      { q: "Can we use our own summary format?", a: "Yes. Choose the terms you want, then save the format for your firm." },
      PRIVATE,
    ],
    photo: "walking",
    also: ["document-review-matrix", "redlining-and-matter-email"],
  },

  employment: {
    title: "AI for employment lawyers · Whitlock",
    description: "Whitlock helps employment lawyers review agreements by state, respond to severance offers and keep sensitive files private.",
    h1: "AI for employment lawyers",
    lede: "Whitlock reviews employment agreements and severance offers, suggests changes and drafts the reply.",
    demo: <WorkflowDemo job={AGREEMENT} />,
    moves: runMoves("Review flagged terms", "Review key terms"),
    does: [
      { clip: "flags", title: "Review agreements", text: "See which terms may not be enforceable where the employee works." },
      { clip: "reply", title: "Respond to severance offers", text: "See the main concerns and start from a draft reply to the employer." },
      { clip: "wall", title: "Keep sensitive files private", text: "Choose who can open files about pay, health or complaints." },
    ],
    outcome: "letter",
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
    photo: "laptops",
    also: ["redlining-and-matter-email"],
  },
};

/** The page that leads to all of them. */
export const AREAS_OVERVIEW: Brief = {
  title: "AI for law firms by practice area · Whitlock",
  description: "See what Whitlock does for personal injury, litigation, corporate, real estate and employment lawyers.",
  h1: "Built for your practice area",
  lede: "Choose your practice area to see what Whitlock can do for your team.",
  demo: (
    <AreaDemo
      jobs={[
        { area: "Personal Injury", job: ACCIDENT },
        { area: "Litigation", job: CHRONOLOGY },
        { area: "Corporate", job: CONSENTS },
        { area: "Real Estate", job: RENEWALS },
        { area: "Employment", job: SEVERANCE },
      ]}
    />
  ),
  moves: [
    { say: "Select a practice area", click: ".q-pick button:nth-of-type(2)", hold: 1200 },
    { say: "Run the workflow", click: ".f-run", hold: 900 },
    { say: "Review conflicts", click: ".f-tabs button:nth-of-type(2)", after: ".f-out[data-on]", hold: 2800 },
    { say: "Select another area", click: ".q-pick button:nth-of-type(4)", hold: 1200 },
    { say: "Review the result", click: ".f-run", hold: 4200 },
  ],
  outcome: "list",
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
  photo: "citing",
};
