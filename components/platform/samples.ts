import type { PlatformSlug } from "@/lib/platform";
import type { AreaSlug } from "@/lib/practice-areas";
import type { UseSlug } from "@/lib/use-cases";

export type Row = {
  /** The few words Whitlock finds in the document. */
  seen: string;
  /** What they mean, in plain words. */
  says: string;
  /** A date or label in front, for a timeline or a summary. */
  lead?: string;
  mark?: { text: string; tone: "good" | "look" | "stop" };
  /** What to ask for instead. */
  fix?: string;
  /** This row's answers when the result is a table, and which one stands out. */
  cells?: [string, string, string];
  odd?: number;
};

/** One job as a picture: what goes in, and the three things that come out. */
export type Sample = {
  /** What goes in. */
  from: string;
  size: string;
  /** Names, when each row comes from its own document. */
  docs?: [string, string, string];
  /** What comes out. The label above it is "What you get" unless it says otherwise. */
  to: string;
  toLabel?: string;
  rows: [Row, Row, Row];
  /** The result as a table, with these columns. */
  heads?: [string, string, string];
  /** The result as a finished document with this title. Court paper has numbered lines. */
  paper?: { title: string; court?: boolean };
  /** A sum under the rows. */
  total?: string;
};

const good = (text: string) => ({ text, tone: "good" as const });
const look = (text: string) => ({ text, tone: "look" as const });
const stop = (text: string) => ({ text, tone: "stop" as const });

export const SAMPLES: Record<PlatformSlug | AreaSlug | UseSlug, Sample> = {
  "matter-intelligence": {
    from: "Your contracts",
    size: "Every file in the matter",
    docs: ["Services agreement", "Office lease", "Supply agreement"],
    toLabel: "You ask",
    to: "Which ones can we end early?",
    rows: [
      { seen: "may end on 60 days’ notice", says: "Services agreement", mark: good("Yes") },
      { seen: "no right to end early", says: "Office lease", mark: stop("No") },
      { seen: "either party, 120 days’ notice", says: "Supply agreement", mark: good("Yes") },
    ],
  },
  "document-review-matrix": {
    from: "Vendor contracts",
    size: "The same questions for each one",
    docs: ["Orbit supply", "Pine Rd services", "Calder software"],
    to: "Every answer in one table",
    heads: ["Renews", "Liability cap", "Notice"],
    rows: [
      { seen: "renews for one-year terms", says: "Orbit supply", cells: ["Yes", "$50,000", "90 days"] },
      { seen: "capped at 12 months’ fees", says: "Pine Rd services", cells: ["No", "12 months", "30 days"] },
      { seen: "nothing limits liability", says: "Calder software", cells: ["Yes", "None", "60 days"], odd: 1 },
    ],
  },
  "work-product-drafting": {
    from: "Case file",
    size: "Reports, statements and testimony",
    docs: ["Police report", "Witness statement", "Deposition"],
    to: "A first draft in court format",
    paper: { title: "Plaintiff’s opposition", court: true },
    rows: [
      { seen: "cited for a red light", says: "The driver ran a red light." },
      { seen: "saw the light turn red", says: "Two witnesses saw it happen." },
      { seen: "I was on a call", says: "The driver was on the phone." },
    ],
  },
  "practice-workflows": {
    from: "The work you repeat",
    size: "A workflow for each kind of document",
    docs: ["NDA", "Lease", "Transcript"],
    to: "The same steps, every time",
    rows: [
      { seen: "duties continue forever", says: "Risks and suggested edits", mark: good("Ready") },
      { seen: "$18,400 a month", says: "A one-page lease summary", mark: good("Ready") },
      { seen: "I was on a call", says: "The key admissions", mark: good("Ready") },
    ],
  },
  "redlining-and-matter-email": {
    from: "Contract in Word",
    size: "Checked against your standards",
    to: "What to change, and how",
    rows: [
      { seen: "shall indemnify Discloser", says: "Only one side is protected", fix: "Protect both sides" },
      { seen: "duties continue forever", says: "Secrecy never ends", fix: "End it after three years" },
      { seen: "may not disclose to anyone", says: "No exception for court orders", fix: "Allow what the law requires" },
    ],
  },
  "medical-chronologies": {
    from: "Medical records",
    size: "Every provider in the case",
    docs: ["Family doctor", "Clinic chart", "MRI report"],
    to: "The treatment, in date order",
    rows: [
      { seen: "follow-up for back pain", lead: "Mar 9", says: "Family doctor" },
      { seen: "partial relief", lead: "Apr 19", says: "Orthopedics", mark: look("41-day gap") },
      { seen: "disc herniation at L4-L5", lead: "Apr 28", says: "MRI" },
    ],
  },
  "medical-specials": {
    from: "Medical bills",
    size: "Every provider in the case",
    docs: ["ER bill", "MRI invoice", "Clinic bills"],
    to: "The total, by provider",
    rows: [
      { seen: "total charges $4,180", says: "Emergency room", mark: good("$4,180") },
      { seen: "lumbar spine $2,150", says: "MRI", mark: good("$2,150") },
      { seen: "$420, billed twice", says: "Orthopedics, possible duplicate", mark: look("$840") },
    ],
    total: "$7,170",
  },
  "settlement-demands": {
    from: "Injury case file",
    size: "Reports, records and bills",
    docs: ["Police report", "MRI report", "Medical bills"],
    to: "A demand letter to review",
    paper: { title: "Demand letter" },
    rows: [
      { seen: "cited for a red light", says: "The other driver ran a red light." },
      { seen: "disc herniation at L4-L5", says: "Our client has a back injury." },
      { seen: "total charges $6,750", says: "Medical bills total $6,750." },
    ],
  },

  "personal-injury": {
    from: "Accident report",
    size: "14 pages",
    to: "The facts that decide the claim",
    rows: [
      { seen: "cited for running a red light", says: "The other driver ran a red light", mark: good("Helps") },
      { seen: "witness at the bus stop", says: "A witness saw the crash", mark: good("Helps") },
      { seen: "stated she felt fine", says: "Our client said she felt fine", mark: look("Hurts") },
    ],
  },
  litigation: {
    from: "Case file",
    size: "Emails, logs and reports",
    docs: ["Repair log", "Email", "Police report"],
    to: "What happened, in order",
    rows: [
      { seen: "driver reports soft brakes", lead: "Jan 8", says: "The driver reports bad brakes" },
      { seen: "it can wait until Monday", lead: "Jan 9", says: "The repair is put off", mark: look("Key fact") },
      { seen: "Mill Road, 6:10 p.m.", lead: "Jan 12", says: "The crash" },
    ],
  },
  corporate: {
    from: "Data room",
    size: "Every contract in the deal",
    docs: ["Supply contract", "Software license", "Office lease"],
    to: "Who must agree before closing",
    rows: [
      { seen: "a merger is an assignment", says: "Supply contract", mark: stop("Consent needed") },
      { seen: "ends if control changes", says: "Software license", mark: stop("Consent needed") },
      { seen: "needs no consent", says: "Office lease", mark: good("No consent") },
    ],
  },
  "real-estate": {
    from: "Lease portfolio",
    size: "Every lease you manage",
    docs: ["88 Mill Rd", "12 Harbor St", "Unit 4, Dock Ln"],
    to: "When to give notice",
    rows: [
      { seen: "notice nine months before", says: "88 Mill Rd", mark: look("Mar 31, 2027") },
      { seen: "180 days before the end", says: "12 Harbor St", mark: good("Jul 4, 2029") },
      { seen: "reasonable notice", says: "Unit 4, Dock Ln", mark: stop("No clear date") },
    ],
  },
  employment: {
    from: "Employment agreement",
    size: "18 pages",
    to: "The terms to question",
    rows: [
      { seen: "any competitor, for two years", says: "The non-compete has no limits", mark: stop("Question") },
      { seen: "owns every idea", says: "The company owns personal ideas", mark: stop("Question") },
      { seen: "salary is $142,000", says: "Pay is clearly stated", mark: good("Clear") },
    ],
  },

  "nda-review": {
    from: "NDA",
    size: "6 pages",
    to: "What to change before you sign",
    rows: [
      { seen: "duties continue forever", says: "Secrecy never ends", fix: "End it after three years" },
      { seen: "whether or not marked", says: "Everything counts as secret", fix: "Cover marked information only" },
      { seen: "will not hire any employee", says: "Hiring is blocked for two years", fix: "Allow public job ads" },
    ],
  },
  "purchase-agreement-review": {
    from: "Purchase agreement",
    size: "74 pages",
    to: "What the buyer should ask for",
    rows: [
      { seen: "survive for six months", says: "Only six months to make a claim", fix: "Ask for 18 months" },
      { seen: "until losses exceed $150,000", says: "The first $150,000 is not covered", fix: "Lower it to $42,000" },
      { seen: "the only source of recovery", says: "No claims beyond the escrow", fix: "Make an exception for fraud" },
    ],
  },
  "change-of-control-review": {
    from: "Contracts in the deal",
    size: "One question for each",
    docs: ["Supply contract", "Services contract", "Office lease"],
    to: "Which ones need consent",
    rows: [
      { seen: "a sale is an assignment", says: "Supply contract", mark: stop("Consent needed") },
      { seen: "by operation of law", says: "Services contract", mark: look("Unclear") },
      { seen: "needs no consent", says: "Office lease", mark: good("No consent") },
    ],
  },
  "diligence-issues-lists": {
    from: "Data room",
    size: "Contracts, leases and records",
    docs: ["Software license", "Lease guaranty", "Supply contract"],
    to: "The biggest risks first",
    rows: [
      { seen: "ends if control changes", says: "Key software stops after the sale", mark: stop("High") },
      { seen: "continues until released", says: "An old rent promise is still active", mark: stop("High") },
      { seen: "By: ________", says: "A supply contract was never signed", mark: look("Medium") },
    ],
  },
  "deposition-digests": {
    from: "Deposition transcript",
    size: "212 pages",
    to: "The answers that matter",
    rows: [
      { seen: "I was on a call", says: "The driver was on the phone", mark: good("Page 42") },
      { seen: "Maybe 40. A bit more.", says: "The driver was over the limit", mark: good("Page 38") },
      { seen: "I don’t recall the order", says: "The call to 911 is unclear", mark: look("Page 51") },
    ],
  },
  "case-chronologies": {
    from: "Case file",
    size: "Emails, logs and reports",
    docs: ["Repair log", "Email", "Police report"],
    to: "One timeline, with conflicts marked",
    rows: [
      { seen: "Jan 8: soft brakes", lead: "Jan 8", says: "Bad brakes are reported", mark: look("Two dates") },
      { seen: "it can wait until Monday", lead: "Jan 9", says: "The repair is delayed" },
      { seen: "Jan 12, 6:10 p.m.", lead: "Jan 12", says: "The crash", mark: look("Two times") },
    ],
  },
  "discovery-responses": {
    from: "Discovery requests",
    size: "First set, 12 requests",
    to: "How to answer each one",
    rows: [
      { seen: "any vehicle ever owned", lead: "No. 4", says: "Asks for too much", mark: stop("Object") },
      { seen: "driver’s logs for January", lead: "No. 5", says: "Fair request", mark: good("Answer") },
      { seen: "emails with your lawyers", lead: "No. 7", says: "Includes privileged emails", mark: stop("Object") },
    ],
  },
  "lease-abstracts": {
    from: "Commercial lease",
    size: "42 pages",
    to: "The lease on one page",
    rows: [
      { seen: "$18,400 a month", lead: "Rent", says: "$18,400 a month" },
      { seen: "ends December 31, 2029", lead: "Ends", says: "December 31, 2029" },
      { seen: "replace the roof", lead: "Roof", says: "Tenant pays", mark: look("Unusual") },
    ],
  },
  "employment-agreement-review": {
    from: "Employment agreement",
    size: "Employee works in Ohio",
    to: "What to change",
    rows: [
      { seen: "any competitor, for two years", says: "The non-compete has no limits", fix: "One year, within 25 miles" },
      { seen: "owns every idea", says: "The company owns personal ideas", fix: "Limit it to work ideas" },
      { seen: "employee pays half", says: "The employee pays for arbitration", fix: "Have the company pay" },
    ],
  },
  "severance-review": {
    from: "Severance offer",
    size: "9 pages",
    to: "What to ask the employer for",
    rows: [
      { seen: "claims after signing", says: "Gives up future claims", fix: "Limit it to past claims" },
      { seen: "five days to sign", says: "Too little time to decide", fix: "Ask for 21 days" },
      { seen: "employee will not say", says: "Only the employee must stay silent", fix: "Make it apply to both sides" },
    ],
  },
};

/** More pictures, for the homepage and the feature pages. */
export const MORE_SAMPLES = {
  dates: {
    from: "Signed contracts",
    size: "Every contract in the matter",
    docs: ["Office lease", "Services agreement", "Supply agreement"],
    to: "A reminder before each date",
    rows: [
      { seen: "notice by January 31", lead: "Jan 31", says: "Lease notice is due", mark: look("30 days left") },
      { seen: "term ends on March 1", lead: "Mar 1", says: "Services term ends", mark: good("59 days left") },
      { seen: "renews unless ended by May 2", lead: "May 2", says: "Supply term renews", mark: good("121 days left") },
    ],
  },
  knew: {
    from: "Crash case file",
    size: "Logs, emails and notes",
    docs: ["Repair log", "Email", "Meeting notes"],
    to: "Who knew before the crash",
    rows: [
      { seen: "driver reports soft brakes", lead: "Jan 8", says: "The driver", mark: look("Before") },
      { seen: "it can wait until Monday", lead: "Jan 9", says: "The manager", mark: look("Before") },
      { seen: "reviewed for the first time", lead: "Jan 15", says: "The owner", mark: good("After") },
    ],
  },
  cites: {
    from: "Legal brief",
    size: "Every case it cites",
    to: "Which citations to check",
    rows: [
      { seen: "Adler v. Finch Supply", says: "The case supports the point", mark: good("Confirmed") },
      { seen: "Brandt v. Colley Mills", says: "The case name is wrong", mark: look("Correct it") },
      { seen: "Marlow v. Tate Holdings", says: "No such case was found", mark: stop("Check it") },
    ],
  },
  closing: {
    from: "Purchase agreement",
    size: "74 pages",
    to: "What is left before closing",
    rows: [
      { seen: "resolutions of Buyer’s board", says: "Board approval", mark: good("Done") },
      { seen: "written consent of the landlord", says: "Landlord’s consent", mark: look("Requested") },
      { seen: "shall deposit $250,000", says: "Escrow deposit", mark: stop("Open") },
    ],
  },
  build: {
    from: "Your request",
    size: "In plain English",
    to: "A workflow your firm can reuse",
    rows: [
      { seen: "find the repair clauses", lead: "Step 1", says: "List every repair clause" },
      { seen: "say who must pay", lead: "Step 2", says: "Show who pays for each" },
      { seen: "write a note to the client", lead: "Step 3", says: "Draft the client note" },
    ],
  },
  email: {
    from: "Email in Outlook",
    size: "One message with two attachments",
    docs: ["Message", "Lease draft", "Notice letter"],
    to: "Everything saved to the matter",
    rows: [
      { seen: "please review by Friday", says: "The message", mark: good("Saved") },
      { seen: "rent for Granite Tower", says: "The lease draft", mark: good("Saved") },
      { seen: "notice to the tenant", says: "The notice letter", mark: good("Saved") },
    ],
  },
  records: {
    from: "Medical records",
    size: "What the file refers to",
    to: "What is missing from the file",
    rows: [
      { seen: "arrived by ambulance", says: "The ambulance bill", mark: good("Letter ready") },
      { seen: "referred to therapy", says: "The therapy notes", mark: good("Letter ready") },
      { seen: "page 3, then page 6", says: "Two pages of the MRI report", mark: good("Letter ready") },
    ],
  },
} satisfies Record<string, Sample>;
