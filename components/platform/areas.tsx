import type { Move } from "@/components/home/demos/Guide";
import { InjuryDemo } from "@/components/home/demos/InjuryDemo";
import { TableDemo } from "@/components/home/demos/TableDemo";
import { WordDemo } from "@/components/home/demos/WordDemo";
import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";
import type { AreaSlug } from "@/lib/practice-areas";
import { AreaDemo } from "./demos/AreaDemo";
import { NO_REAL_RECORDS, REAL_RECORDS, SCANS, type PlatformContent } from "./pages";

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

export const LIMITS = {
  q: "How many files can a workflow read?",
  a: "The limit depends on the length of the documents. If a selection is too large, Whitlock asks you to choose fewer files. For larger sets, use a review table, which reads each document separately.",
};

export const AREA_CONTENT: Record<AreaSlug, PlatformContent> = {
  "personal-injury": {
    title: "AI for personal injury law firms · Whitlock",
    description: "Whitlock helps personal injury firms review accident reports, organize medical records, total bills and draft demand letters with cited sources.",
    h1: "AI for personal injury firms",
    lede: "Prepare claims from accident report to demand letter. Whitlock extracts the key facts, organizes the medical record and cites the source of each entry.",
    care: NO_REAL_RECORDS,
    demo: <WorkflowDemo job={ACCIDENT} />,
    moves: runMoves("Supporting facts", "Adverse facts", "Follow-up actions"),
    outcome: "timeline",
    how: [
      { title: "Add the case file", text: "Upload the accident report, medical records and bills." },
      { title: "Organize the evidence", text: "Whitlock arranges visits and bills by date and identifies missing records." },
      { title: "Prepare the demand", text: "Draft the letter from the same record and review each section." },
    ],
    pointsTitle: "Support at every stage of the claim",
    points: [
      { clip: "gap", title: "Treatment timeline", text: "View visits, injuries and bills in date order, with gaps in care of more than 30 days identified." },
      { clip: "missing", title: "Outstanding records", text: "Identify records the file refers to but does not contain, and prepare the request letters." },
      { clip: "duplicate", title: "Medical specials", text: "Total bills by provider and review possible duplicates before they affect the claim." },
      { figure: "scales", title: "Early case assessment", text: "The accident report summary sets out the facts that support the claim alongside those that weaken it." },
      { figure: "letter", title: "Demand letters", text: "Draft each section from the record, with a note wherever a detail needs to be confirmed." },
      { figure: "calendar", title: "Limitations reminders", text: "Enter the limitations date, and the matter team is reminded 180, 90, 30 and 7 days in advance." },
    ],
    second: {
      title: "From medical records to demand letter",
      text: "Review the treatment timeline, identify missing records and open the sources behind the draft letter.",
      demo: <InjuryDemo />,
      moves: [
        { say: "Open a visit", click: ".i-rows button:nth-of-type(2)", hold: 2600 },
        { say: "View missing records", click: ".i-tabs button:nth-of-type(2)", hold: 2600 },
        { say: "Read the demand", click: ".i-tabs button:nth-of-type(3)", hold: 2600 },
        { say: "Open a source", click: ".i-cite:nth-of-type(3)", hold: 2800 },
      ],
    },
    faq: [
      REAL_RECORDS,
      { q: "When should we use an injury case instead of a workflow?", a: "A workflow suits a short file. An injury case suits a full claim, because it keeps the records, bills, reminders and demand letter together as the file develops." },
      { q: "Is Whitlock suitable for defense firms?", a: "The injury tools were designed for plaintiff work. Defense teams can use the timeline and billing totals to assess a claim." },
      SCANS,
    ],
    related: ["medical-chronologies", "medical-specials", "settlement-demands"],
  },

  litigation: {
    title: "AI for litigation teams · Whitlock",
    description: "Whitlock helps litigation teams summarize depositions, build case chronologies, draft discovery responses and analyze the factual record.",
    h1: "AI for litigation teams",
    lede: "Build a clear view of the factual record. Whitlock organizes events, identifies conflicts between documents and prepares first drafts from the case file.",
    demo: <WorkflowDemo job={CHRONOLOGY} />,
    moves: runMoves("Review the chronology", "Review conflicts"),
    outcome: "timeline",
    how: [
      { title: "Add the case documents", text: "Place pleadings, emails, logs and transcripts in one Vault." },
      { title: "Establish the facts", text: "Whitlock extracts people, dates and events, with the source of each." },
      { title: "Prepare the next step", text: "Use the chronology for depositions, discovery responses and motions." },
    ],
    pointsTitle: "From the initial complaint to deposition",
    points: [
      { clip: "timeline", title: "Fact analysis", text: "Establish who knew what, and when, with reference to the earliest supporting document." },
      { clip: "depo", title: "Deposition summaries", text: "Review admissions and follow-up questions with page and line references." },
      { clip: "draft", title: "Court-ready formatting", text: "Apply standard court paper or California’s 28-line format. The date and signature are left blank for completion." },
      { figure: "branches", title: "Conflicting evidence", text: "Each chronology includes a list of events that the documents date or describe differently." },
      { figure: "stamp", title: "Discovery responses", text: "Receive a draft response to each request, with suggested objections and items for the client to confirm." },
      { figure: "microphone", title: "Deposition outlines", text: "Prepare questions, exhibits and target admissions based on your objectives for the witness." },
    ],
    second: {
      title: "Deposition analysis",
      text: "The summary is organized by topic with page and line references, followed by admissions and recommended follow-up.",
      demo: <WorkflowDemo />,
      moves: runMoves("Review admissions", "Review follow-ups"),
    },
    faq: [
      { q: "Can we rely on the deadlines Whitlock suggests?", a: "Suggested deadlines are marked [VERIFY]. Confirm each date against the applicable court rules and orders before adding it to your calendar." },
      { q: "Does Whitlock decide which objections to raise?", a: "No. It suggests objections that may apply, with a reason for each. The lawyer decides which to assert." },
      { q: "How is access to a case controlled?", a: "You decide who can open each Vault. An ethical wall can exclude any member of the firm, including administrators." },
      LIMITS,
    ],
    related: ["matter-intelligence", "work-product-drafting", "practice-workflows"],
  },

  corporate: {
    title: "AI for corporate and M&A lawyers · Whitlock",
    description: "Whitlock helps corporate lawyers review NDAs and purchase agreements, identify change-of-control terms, conduct diligence and manage closings.",
    h1: "AI for corporate and M&A lawyers",
    lede: "Support transactions from first NDA to closing. Whitlock reviews agreements, identifies key risks and references the section behind each finding.",
    demo: <WorkflowDemo job={CONSENTS} />,
    moves: runMoves("Required consents", "Unclear provisions"),
    outcome: "table",
    how: [
      { title: "Add the data room", text: "Upload a folder or zip archive to a Vault for the transaction." },
      { title: "Review the contracts", text: "Whitlock identifies risks, required consents and missing documents." },
      { title: "Plan the closing", text: "Track the signatures, consents and filings required to close." },
    ],
    pointsTitle: "Support throughout the transaction",
    points: [
      { clip: "redline", title: "NDA review", text: "Each risk is rated and explained, with suggested wording for the other party." },
      { clip: "consent", title: "Consent analysis", text: "Review every contract in a Vault and identify those that require consent before closing." },
      { clip: "closing", title: "Closing management", text: "Prepare deal documents from a term sheet and track the signatures, consents and filings required to close." },
      { figure: "lens", title: "Due diligence", text: "Set out the client’s priorities and receive issues ranked by risk, with a list of documents that appear to be missing." },
      { figure: "puzzle", title: "Purchase agreements", text: "Summarize price, escrow, indemnity and closing conditions, followed by the principal issues for the buyer." },
      { figure: "severed", title: "Draft comparison", text: "Compare two versions clause by clause, with a memo on the material differences." },
    ],
    second: {
      title: "Contract review in Word",
      text: "Apply the edits you accept. Each is recorded as a tracked change, with the reason in a comment.",
      demo: <WordDemo />,
      moves: [
        { say: "Apply an edit", click: ".d-issue:nth-child(2) .d-yes", hold: 2800 },
        { say: "Dismiss an edit", click: ".d-issue:nth-child(4) .d-do button:nth-of-type(2)", hold: 1700 },
        { say: "Complete the review", click: ".d-issue:nth-child(3) .d-yes", hold: 2800 },
      ],
    },
    faq: [
      LIMITS,
      { q: "Can reviews be adapted for the other side?", a: "Yes. The standard NDA review represents the receiving party, and the purchase agreement summary represents the buyer. Both can be edited and saved for the other side." },
      { q: "Will Whitlock identify every change-of-control clause?", a: "Wording varies widely, and no automated review is complete. Read the assignment and termination provisions of key contracts in full." },
    ],
    related: ["document-review-matrix", "redlining-and-matter-email", "work-product-drafting"],
  },

  "real-estate": {
    title: "AI for real estate lawyers · Whitlock",
    description: "Whitlock helps real estate lawyers abstract leases, compare portfolios, track renewal and notice dates, and draft tenant estoppel certificates.",
    h1: "AI for real estate lawyers",
    lede: "Review a single lease or an entire portfolio. Whitlock extracts key terms, compares provisions and tracks the dates that require action.",
    demo: <TableDemo />,
    moves: [
      { say: "Compare the leases", click: ".r-up", hold: 1500 },
      { say: "Open a source", click: ".t-turn:nth-child(1) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(1)[data-done]", hold: 2600 },
      { say: "Ask a follow-up", click: ".r-up", hold: 1500 },
      { say: "Verify the answer", click: ".t-turn:nth-child(2) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(2)[data-done]", hold: 2600 },
    ],
    outcome: "timeline",
    how: [
      { title: "Add the leases", text: "Upload each lease together with its amendments." },
      { title: "Abstract the terms", text: "Whitlock records rent, options, repairs and notice periods with section references." },
      { title: "Monitor the dates", text: "The matter team is reminded 90, 30 and 7 days before the key dates in tracked leases." },
    ],
    pointsTitle: "Lease review and portfolio management",
    points: [
      { clip: "abstract", title: "Lease abstracts", text: "Summarize rent, options, repairs, insurance and unusual clauses, with a section reference for each term." },
      { clip: "table", title: "Portfolio analysis", text: "Apply the same questions to every lease and export the answers and quotes to Excel." },
      { clip: "reminder", title: "Date monitoring", text: "The matter team receives reminders 90, 30 and 7 days before the key dates in tracked leases." },
      { figure: "keys", title: "Renewal deadlines", text: "Notice deadlines are calculated from each lease and sorted by date. Unclear terms are marked [VERIFY]." },
      { figure: "certificate", title: "Estoppel certificates", text: "Prepare a draft certificate from the lease, with brackets where further information is required." },
      { figure: "calendar", title: "Calendar integration", text: "A private calendar link adds key dates to the calendar your team already uses." },
    ],
    second: {
      title: "Renewal and notice deadlines",
      text: "Review every lease in a Vault for upcoming deadlines, together with a list of dates that require manual confirmation.",
      demo: <WorkflowDemo job={RENEWALS} />,
      moves: runMoves("Review deadlines", "Dates to verify"),
    },
    faq: [
      { q: "How reliable are the calculated dates?", a: "Whitlock calculates dates from the terms it finds. Amendments and unusual clauses can change the result, so read the underlying clause before relying on a date." },
      { q: "Can we customize the lease abstract?", a: "Yes. Add terms such as parking or signage, then save the revised version for your firm." },
      SCANS,
      LIMITS,
    ],
    related: ["document-review-matrix", "matter-intelligence", "practice-workflows"],
  },

  employment: {
    title: "AI for employment lawyers · Whitlock",
    description: "Whitlock helps employment lawyers review agreements by jurisdiction, assess severance offers, draft replies and review handbook policies.",
    h1: "AI for employment lawyers",
    lede: "Review agreements, severance offers and workplace policies. Whitlock summarizes the terms, identifies provisions of concern and marks points of law for verification.",
    demo: <WorkflowDemo job={AGREEMENT} />,
    moves: runMoves("Review flagged terms", "Review key terms"),
    outcome: "list",
    how: [
      { title: "Add the document", text: "Select the agreement, handbook or severance offer, and state where the employee works." },
      { title: "Identify the concerns", text: "Whitlock flags terms that may not be enforceable and marks points of law [VERIFY]." },
      { title: "Prepare the response", text: "Adapt the suggested wording, or draft an email requesting changes." },
    ],
    pointsTitle: "Support for employer and employee matters",
    points: [
      { clip: "flags", title: "Review by jurisdiction", text: "Specify where the employee works, and Whitlock flags terms that may not be enforceable there." },
      { clip: "wall", title: "Confidential matters", text: "Restrict access to files containing pay, health or complaint information." },
      { clip: "reply", title: "Severance review", text: "Summarize the offer, identify concerns for the employee and prepare a reply to the employer." },
      { figure: "handbook", title: "Handbook review", text: "Compare a handbook with a new rule. Whitlock cites the relevant policies, identifies gaps and suggests wording." },
      { figure: "columns", title: "Agreement comparison", text: "Compare a set of agreements in a review table and identify terms that differ." },
      { figure: "plane", title: "Client updates", text: "Turn a document and your notes into a clear update for the client." },
    ],
    second: {
      title: "Severance agreement review",
      text: "The workflow identifies concerns in the offer and drafts an email requesting changes.",
      demo: <WorkflowDemo job={SEVERANCE} />,
      moves: runMoves("Review concerns", "Read the reply"),
    },
    faq: [
      { q: "Does Whitlock apply current state law?", a: "Whitlock has general legal knowledge that may be incomplete or out of date. Points of law are marked [VERIFY] and must be confirmed by a lawyer." },
      { q: "Can it be used for employers?", a: "Yes. Agreement and handbook reviews suit either side. The severance review is written for the employee and can be edited for the employer." },
      { q: "How is employee information protected?", a: "You control access to each matter, and an ethical wall can exclude any member of the firm. Your content is not used to train AI models." },
    ],
    related: ["practice-workflows", "document-review-matrix", "redlining-and-matter-email"],
  },
};

/** The page that leads to all of them. */
export const AREAS_OVERVIEW: PlatformContent = {
  title: "AI for law firms by practice area · Whitlock",
  description: "Explore Whitlock for personal injury, litigation, corporate, real estate and employment law, with ready-made workflows for each practice area.",
  h1: "Built for your practice area",
  lede: "Whitlock includes ready-made workflows for five practice areas. Each can be adapted to the way your firm works.",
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
    { title: "Select a workflow", text: "Choose from ready-made workflows for five practice areas." },
    { title: "Run it on your documents", text: "Whitlock applies each step to the document or Vault you select." },
    { title: "Review the findings", text: "Check each finding against its page, line or section reference." },
  ],
  pointsTitle: "Consistent standards across every practice",
  points: [
    { clip: "depo", title: "Referenced findings", text: "Findings include a page, line or section reference to support verification." },
    { clip: "reminder", title: "Date monitoring", text: "Matter teams receive reminders 90, 30 and 7 days before key dates in tracked contracts and leases." },
    { clip: "wall", title: "Matter-level access", text: "You decide who can open each matter. Ethical walls apply to every member of the firm, including administrators." },
  ],
  faq: [
    { q: "What if our practice area is not listed?", a: "Search, review tables and drafting support any practice area. You can also create a workflow by describing the task." },
    { q: "Is there an additional cost for each practice area?", a: "No. All ready-made workflows are included in every plan." },
    { q: "Does Whitlock apply the law of our jurisdiction?", a: "Whitlock works from the documents you provide. Any point of law it raises must be verified by a lawyer." },
    LIMITS,
    REAL_RECORDS,
  ],
  related: ["practice-workflows", "matter-intelligence", "document-review-matrix"],
};
