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
};

/** One job as a picture: what goes in, and the three things that come out. */
export type Sample = {
  /** What goes in. */
  from: string;
  size: string;
  /** Names, when each row comes from its own document. */
  docs?: [string, string, string];
  /** What comes out. */
  to: string;
  rows: [Row, Row, Row];
};

const good = (text: string) => ({ text, tone: "good" as const });
const look = (text: string) => ({ text, tone: "look" as const });
const stop = (text: string) => ({ text, tone: "stop" as const });

export const SAMPLES: Record<AreaSlug | UseSlug, Sample> = {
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
