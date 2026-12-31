/** What a document looks like: a page from a file, an email, court paper, or a file this person cannot open. */
export type Look = "page" | "email" | "court" | "closed";

/**
 * A page on the right of the window. In a line, {1|words} are the words behind the first point,
 * {1-words} are struck out and {1+words} are added as a tracked change.
 */
export type ProofDoc = { file: string; where: string; head?: string; lines: string[]; look?: Look };
export type Tone = "good" | "look" | "stop";
/** A point on the left. `doc` is the page it comes from, `mark` the number of its passage when that is not its own place in the list, and `none` is what to say when no passage supports it. */
export type ProofItem = { say: string; sub?: string; end?: string; tone?: Tone; doc?: number; mark?: number; none?: string };

export type Proof = {
  /** The small line above the heading, such as Key terms. */
  tag: string;
  /** What the window shows, for people who cannot see it. */
  shows: string;
  title: string;
  /** A question or an instruction, shown as a message. */
  ask?: string;
  view?: "rows" | "answer" | "letter";
  items: ProofItem[];
  docs: ProofDoc[];
  /** What the work ends in, such as a Word file. */
  done?: string;
};

type Fix = { name: string; rule: string; text: string };

/** A contract checked against a playbook. Two clauses get an edit, and one already meets the standard. */
const redline = (file: string, book: string, head: string, fixes: [Fix, Fix], fine: Fix): Proof => ({
  tag: "Tracked changes",
  shows: `${file} checked against the ${book}. Two clauses have a suggested edit in tracked changes, and one meets the standard.`,
  title: book,
  items: [
    ...fixes.map(({ name, rule }): ProofItem => ({ say: name, sub: rule, end: "Edit ready", tone: "look" })),
    { say: fine.name, sub: fine.rule, end: "Meets standard", tone: "good" },
  ],
  docs: [{ file, where: "Tracked changes", head, lines: [...fixes.map((f) => f.text), fine.text] }],
  done: "Opens in Word",
});

/** Who can open a matter, and what each person sees. */
const wall = (matter: string, file: string, where: string, head: string, lines: string[]): Proof => ({
  tag: "Ethical wall",
  shows: `Access to the ${matter}. A partner and a paralegal can open the file. An associate and an administrator are blocked.`,
  title: matter,
  items: [
    { say: "A. Chen", sub: "Partner", end: "Can open", tone: "good" },
    { say: "S. Patel", sub: "Paralegal", end: "Can open", tone: "good" },
    { say: "J. Ortiz", sub: "Associate", end: "Blocked", tone: "stop", doc: 1 },
    { say: "M. Webb", sub: "Administrator", end: "Blocked", tone: "stop", doc: 1 },
  ],
  docs: [{ file, where, head, lines }, { file: matter, where: "No access", look: "closed", lines: ["This matter is closed to you.", "Its files do not appear in search, chat, Word or Outlook."] }],
});

/** Several contracts read for one term. Each answer opens the page it comes from. */
const compare = (tag: string, title: string, ask: string, found: { name: string; end: string; tone: Tone; where: string; head: string; line?: string; none?: string; rest: string }[]): Proof => ({
  tag,
  shows: `${title}. ${found.length} documents are compared, and each answer opens the page it comes from.`,
  title,
  ask,
  items: found.map((f, i) => ({ say: f.name, end: f.end, tone: f.tone, doc: i, none: f.none })),
  docs: found.map((f) => ({ file: `${f.name}.pdf`, where: f.where, head: f.head, lines: f.line ? [f.line, f.rest] : [f.rest] })),
  done: "Exports to Excel with quotes and pages",
});

type Dates = { file: string; where: string; head: string; lines: string[]; ends: string; notice: string; first: string };
/** The dates in one contract, and the reminders they lead to. */
const reminder = ({ file, where, head, lines, ends, notice, first }: Dates): Proof => ({
  tag: "Key dates",
  shows: `The end date and the notice date in ${file}, with the words they come from, and reminders 90, 30 and 7 days before.`,
  title: "Key dates",
  items: [
    { say: "Term ends", end: ends },
    { say: "Last day to give notice", end: notice, tone: "look" },
    { say: "First reminder", sub: "Then 30 and 7 days before", end: first, tone: "good", mark: 2 },
  ],
  docs: [{ file, where, head, lines }],
  done: "Added to the matter’s key dates",
});

/** A task in plain English, the steps Whitlock suggests, and the part of the result each step produces. */
const steps = (ask: string, names: [string, string, string], file: string, head: string, lines: [string, string, string]): Proof => ({
  tag: "Your own workflow",
  shows: `A task described in one sentence becomes three steps. Each step is matched to its part of ${file}.`,
  title: "New workflow",
  ask,
  items: names.map((say, i) => ({ say, end: `Step ${i + 1}` })),
  docs: [{ file, where: "Result", head, lines }],
  done: "Saved for the firm",
});

/** A new federal rule, and the contracts that mention its topic. */
const rule = (topic: string, notice: string, hits: [Hit, Hit]): Proof => ({
  tag: "New federal rules",
  shows: `A new federal rule on ${topic}, and two contracts it may affect, each open at the clause that mentions the topic.`,
  title: `Topic: ${topic}`,
  items: [
    { say: "New rule published", end: "Today", tone: "look" },
    ...hits.map((h, i): ProofItem => ({ say: h.name, end: "May be affected", tone: "look", doc: i + 1 })),
  ],
  docs: [
    { file: "Federal Register", where: "Final rule", head: "Summary", lines: [`{1|${notice}}`, "This rule takes effect 60 days after publication."] },
    ...hits.map((h) => ({ file: `${h.name}.pdf`, where: h.where, head: h.head, lines: h.lines })),
  ],
  done: "Checked daily",
});
type Hit = { name: string; where: string; head: string; lines: string[] };

const LEASE = "88 Mill Road lease.pdf";
const CRASH_LOG: ProofDoc = { file: "Repair log.pdf", where: "Page 2 of 6", head: "Truck 14", lines: ["{1|Jan 8. Driver reports soft brakes.} Truck returned to service.", "Jan 20. Front pads and rotors replaced."] };

/** Every window the public pages can show. */
export const PROOFS = {
  /* ---------- search, tables and drafting ---------- */
  ask: {
    tag: "Answers with sources",
    shows: "A question about a lease renewal. Each sentence of the answer opens the lease at the words it comes from.",
    title: "Office lease",
    ask: "What happens if we miss the renewal date?",
    view: "answer",
    items: [
      { say: "The lease renews for five more years." },
      { say: "To prevent that, notice is due 180 days before the lease ends." },
      { say: "Rent in the renewal term moves to the market rate." },
    ],
    docs: [{ file: "Office lease.pdf", where: "Page 9 of 42", head: "12. Renewal", lines: ["This Lease {1|renews for one further term of five years} unless Tenant gives written notice that it will vacate.", "Tenant shall deliver that notice {2|at least 180 days before the Expiration Date}.", "Rent during the renewal term {3|will be the fair market rent} set under Section 4."] }],
  },
  table: compare("Portfolio review", "Lease portfolio", "Which leases can end early?", [
    { name: "12 Harbor St", end: "Yes", tone: "good", where: "Page 14 of 38", head: "18. Early Termination", line: "{1|Tenant may end this Lease on six months’ written notice} at any time after the first year.", rest: "Tenant shall pay all rent due through the termination date." },
    { name: "88 Mill Rd", end: "No", tone: "stop", where: "Page 6 of 42", head: "3. Term", line: "{2|Neither party may end this Lease before the Expiration Date}, except as stated in Section 21.", rest: "Section 21 applies only to fire or other casualty." },
    { name: "Unit 4, Dock Ln", end: "After year five", tone: "look", where: "Page 9 of 30", head: "11. Landlord’s Option", line: "{3|Landlord may end this Lease after the fifth year on 12 months’ notice.}", rest: "Landlord shall return the Security Deposit within 30 days." },
    { name: "7 Station Sq", end: "If sold", tone: "look", where: "Page 17 of 44", head: "24. Sale of the Building", line: "{4|If the Building is sold, the new owner may end this Lease} on 180 days’ notice.", rest: "Tenant shall be told of any sale within ten days." },
  ]),
  draft: {
    tag: "Drafts with sources",
    shows: "A draft opposition. Each fact in the draft opens the testimony or report that supports it.",
    title: "Opposition to motion",
    view: "letter",
    items: [
      { say: "Two witnesses saw the light turn red before the truck entered the intersection." },
      { say: "The driver admits that he was on a call at the time.", doc: 1 },
      { say: "The company knew of the soft brakes four days earlier.", doc: 2 },
    ],
    docs: [
      { file: "Police report.pdf", where: "Page 3 of 5", head: "Witness statements", lines: ["R. Ellis and D. Moore were on the north corner.", "{1|Both state that the light was red when the truck entered the intersection.}"] },
      { file: "Marsh deposition.pdf", where: "Page 42", look: "court", lines: ["Q. Where was your phone?", "{2|A. I was on a call when the light changed.}", "Q. Were you holding it?", "A. Yes."] },
      { file: "Repair log.pdf", where: "Page 2 of 6", head: "Truck 14", lines: ["{3|Jan 8. Driver reports soft brakes.} Truck returned to service.", "Jan 20. Front pads and rotors replaced."] },
    ],
    done: "Download for Word or format for court",
  },
  verify: {
    ...compare("Team review", "Vendor contracts", "What is the liability cap in each contract?", [
      { name: "Orbit supply", end: "Verified", tone: "good", where: "Page 7 of 16", head: "9. Liability", line: "Supplier’s total liability {1|shall not exceed $50,000} in any contract year.", rest: "This limit does not apply to claims for injury." },
      { name: "Pine Rd services", end: "Verified", tone: "good", where: "Page 5 of 12", head: "7. Limit of Liability", line: "Liability is limited to {2|the fees paid in the twelve months before the claim}.", rest: "Neither party is liable for lost profits." },
      { name: "Calder software", end: "Flagged", tone: "look", where: "Page 11 of 24", head: "14. Warranties", none: "No liability cap was found in this contract.", rest: "The Software is provided for Customer’s internal use. Provider warrants that it will perform as described in the Documentation." },
    ]),
  },
  build: steps("Review a lease for repair costs and prepare a client note.", ["Locate the repair clauses", "Identify who is responsible", "Prepare the client note"], "Client note.docx", "Repairs at 88 Mill Road", ["{1|Repairs are covered in Sections 8, 9 and 14 of the lease.}", "{2|You are responsible for the interior. The landlord maintains the roof and structure.}", "{3|We suggest asking the landlord to confirm who pays for the heating system before you sign.}"]),
  email: {
    tag: "Matter email",
    shows: "An email and its two attachments saved to a matter as three files.",
    title: "Harbor lease matter",
    items: [
      { say: "Email from Dana Cole", end: "Saved", tone: "good" },
      { say: "Signed lease.pdf", end: "Saved", tone: "good" },
      { say: "Floor plan.pdf", end: "Saved", tone: "good" },
    ],
    docs: [{ file: "Outlook", where: "Dana Cole", look: "email", head: "Signed lease and floor plan", lines: ["{1|Both are attached. Can you check the repair clause before Friday?}", "{2|Signed lease.pdf}", "{3|Floor plan.pdf}"] }],
    done: "Three files in the matter",
  },

  /* ---------- contracts checked against a standard ---------- */
  redline: redline("Services agreement.docx", "Supplier playbook", "9. Liability and term", [
    { name: "Liability cap", rule: "At least 12 months of fees", text: "Provider’s total liability shall not exceed the fees paid in the {1-three (3) months} {1+twelve (12) months} before the claim." },
    { name: "Renewal notice", rule: "No more than 30 days", text: "Either party may prevent renewal by giving {2-ninety (90) days’} {2+thirty (30) days’} notice." },
  ], { name: "Governing law", rule: "New York or Delaware", text: "{3|This Agreement is governed by the laws of New York.}" }),
  "redline-nda": redline("Mutual NDA.docx", "NDA playbook", "4. Confidential information", [
    { name: "Length of the duty", rule: "Three years at most", text: "These duties continue {1-in perpetuity} {1+for three (3) years after disclosure}." },
    { name: "Missing exception", rule: "Allow disclosure the law requires", text: "Recipient shall not disclose Confidential Information to any person{2+, except as required by law}." },
  ], { name: "Return of documents", rule: "On written request", text: "{3|Recipient shall return or destroy all copies on written request.}" }),
  "redline-purchase": redline("Purchase agreement.docx", "Buyer’s issues", "8. Indemnification", [
    { name: "Cap on claims", rule: "The cap is low for this price", text: "Seller’s liability shall not exceed {1-five percent (5%)} {1+ten percent (10%)} of the Purchase Price." },
    { name: "Time to claim", rule: "Allow one full audit cycle", text: "Buyer may bring a claim within {2-six (6) months} {2+eighteen (18) months} after Closing." },
  ], { name: "Escrow", rule: "Funds held to support claims", text: "{3|$420,000 of the Purchase Price will be held in escrow.}" }),
  "redline-employment": redline("Employment agreement.docx", "Employee’s issues", "8. After employment", [
    { name: "Non-compete", rule: "The area is not defined", text: "Employee shall not work for a competitor for {1-two (2) years} {1+six (6) months within Franklin County, Ohio}." },
    { name: "Personal projects", rule: "The clause covers all inventions", text: "Employee assigns all inventions {2+made with Company equipment or during working hours}." },
  ], { name: "Final pay", rule: "Paid on the next pay date", text: "{3|Earned salary is payable on the next regular pay date.}" }),
  "redline-privacy": redline("Business associate agreement.docx", "Privacy standards", "3. Duties of the vendor", [
    { name: "Report of a breach", rule: "Within five days", text: "Vendor shall report a breach within {1-sixty (60) days} {1+five (5) days} of discovery." },
    { name: "Subcontractors", rule: "The same duties in writing", text: "Vendor may use subcontractors{2+ that agree in writing to the same duties}." },
  ], { name: "Return of data", rule: "At the end of the contract", text: "{3|Vendor shall return or destroy all protected information on termination.}" }),
  "redline-customer": redline("Customer agreement.docx", "Customer playbook", "6. Data and liability", [
    { name: "Use of customer data", rule: "Allow use in aggregate form", text: "Provider shall not use Customer Data for any other purpose{1+, except in aggregate form that does not identify Customer}." },
    { name: "Liability cap", rule: "12 months of fees", text: "Provider’s liability is {2-unlimited} {2+limited to the fees paid in the prior twelve (12) months}." },
  ], { name: "Payment", rule: "Within 30 days", text: "{3|Customer shall pay each invoice within thirty days.}" }),
  "redline-supply": redline("Parts supply agreement.docx", "Buyer’s playbook", "5. Price and tooling", [
    { name: "Price increases", rule: "Once a year, with a limit", text: "Supplier may raise its prices {1-at any time} {1+once each year, by no more than three percent (3%)}." },
    { name: "Ownership of tooling", rule: "The buyer owns what it pays for", text: "Tooling paid for by Buyer is the property of {2-Supplier} {2+Buyer}." },
  ], { name: "Delivery", rule: "Within 30 days of an order", text: "{3|Supplier shall deliver each order within thirty days.}" }),
  "nda-table": compare("Many NDAs at once", "Signed NDAs", "How long does each duty last?", [
    { name: "Ashby Labs", end: "3 years", tone: "good", where: "Page 2 of 4", head: "5. Term", line: "The duties in this Agreement {1|last for three years after disclosure}.", rest: "Trade secrets remain protected for as long as the law allows." },
    { name: "Corven Group", end: "No end date", tone: "look", where: "Page 3 of 5", head: "6. Duration", line: "Recipient’s duties {2|continue in perpetuity}.", rest: "The duties survive the end of any business relationship." },
    { name: "Tilden Media", end: "1 year", tone: "good", where: "Page 1 of 2", head: "3. Term", line: "Each party’s duties {3|end one year after the Effective Date}.", rest: "Either party may end discussions at any time." },
  ]),
  "nda-steps": steps("Check an NDA against our terms and list what to change.", ["Summarize the key terms", "Compare them with our standards", "List the changes to request"], "NDA review.docx", "Ashby Labs NDA", ["{1|Mutual NDA. Three-year term. New York law.}", "{2|Two terms depart from the firm’s standards: the non-solicit and the missing exception for disclosure required by law.}", "{3|Request both changes before signing. Suggested wording follows.}"]),

  /* ---------- deals ---------- */
  terms: {
    tag: "Deal terms",
    shows: "The price, escrow and cap in a purchase agreement, each with its section. The basket is not stated.",
    title: "Deal summary",
    items: [
      { say: "Price", end: "$4.2 million" },
      { say: "Escrow", end: "10%, 18 months" },
      { say: "Cap on claims", end: "10% of the price" },
      { say: "Basket", end: "Not stated", tone: "look", none: "No basket for claims was found in this agreement." },
    ],
    docs: [{ file: "Purchase agreement.pdf", where: "Page 12 of 68", head: "2.3 Purchase Price", lines: ["At Closing, Buyer shall pay {1|$4,200,000}, less the Escrow Amount.", "The Escrow Agent shall hold {2|$420,000 for eighteen (18) months} after Closing.", "Seller’s liability for claims {3|shall not exceed ten percent (10%) of the Purchase Price}."] }],
    done: "Download as a Word document",
  },
  consent: {
    ...compare("Required consents", "Data room contracts", "Which contracts need consent to a sale?", [
      { name: "Harbor supply", end: "Consent needed", tone: "look", where: "Page 11 of 20", head: "14.2 Assignment", line: "{1|A merger or sale of Supplier is an assignment that requires Customer’s prior written consent.}", rest: "Consent may not be unreasonably withheld." },
      { name: "Orbit lease", end: "Not needed", tone: "good", where: "Page 19 of 40", head: "22. Transfer", line: "{2|Tenant may transfer this Lease to a buyer of its business} on written notice to Landlord.", rest: "Tenant remains liable for rent through the transfer date." },
      { name: "Pine Rd services", end: "Unclear", tone: "look", where: "Page 6 of 12", head: "10. General", line: "{3|Neither party may assign this Agreement without consent.}", rest: "The Agreement does not say whether a sale of shares is an assignment." },
    ]),
  },
  "consent-track": {
    tag: "Closing checklist",
    shows: "Three consents on a closing checklist, with the status of each and the clause that requires it.",
    title: "Consents to obtain",
    items: [
      { say: "Harbor supply", sub: "Written consent", end: "Received", tone: "good" },
      { say: "Merrow supply", sub: "Written consent", end: "Requested", tone: "look", doc: 1 },
      { say: "Calder license", sub: "Consent of licensor", end: "To request", tone: "stop", doc: 2 },
    ],
    docs: [
      { file: "Harbor supply.pdf", where: "Page 11 of 20", head: "14.2 Assignment", lines: ["{1|A merger or sale of Supplier is an assignment that requires Customer’s prior written consent.}", "Consent may not be unreasonably withheld."] },
      { file: "Merrow supply.pdf", where: "Page 8 of 15", head: "12. Change of Control", lines: ["{2|Customer’s consent is required before any change in control of Supplier.}", "Customer shall respond within fifteen days."] },
      { file: "Calder license.pdf", where: "Page 4 of 9", head: "7. Transfer", lines: ["{3|This license ends on a sale of Licensee unless Licensor agrees in writing.}", "Licensor may charge a transfer fee."] },
    ],
  },
  "consent-verify": {
    tag: "Team review",
    shows: "Three contracts divided among a deal team. Two are verified and one is flagged for a second look.",
    title: "Consent review",
    items: [
      { say: "Harbor supply", sub: "Assigned to S. Patel", end: "Verified", tone: "good" },
      { say: "Orbit lease", sub: "Assigned to J. Ortiz", end: "Verified", tone: "good", doc: 1 },
      { say: "Pine Rd services", sub: "Assigned to A. Chen", end: "Flagged", tone: "look", doc: 2 },
    ],
    docs: [
      { file: "Harbor supply.pdf", where: "Page 11 of 20", head: "14.2 Assignment", lines: ["{1|A merger or sale of Supplier is an assignment that requires Customer’s prior written consent.}", "Consent may not be unreasonably withheld."] },
      { file: "Orbit lease.pdf", where: "Page 19 of 40", head: "22. Transfer", lines: ["{2|Tenant may transfer this Lease to a buyer of its business} on written notice to Landlord.", "Tenant remains liable for rent through the transfer date."] },
      { file: "Pine Rd services.pdf", where: "Page 6 of 12", head: "10. General", lines: ["{3|Neither party may assign this Agreement without consent.}", "The Agreement does not say whether a sale of shares is an assignment."] },
    ],
    done: "Exports to Excel with quotes and pages",
  },
  risk: {
    tag: "Issues by risk",
    shows: "Issues from a data room rated high, medium or low. Each one opens the document it comes from.",
    title: "Issues list",
    items: [
      { say: "License ends on a sale", sub: "Request consent before closing", end: "High", tone: "stop" },
      { say: "Guaranty never released", sub: "Obtain a release from the bank", end: "High", tone: "stop", doc: 1 },
      { say: "Supply contract unsigned", sub: "Ask for the signed copy", end: "Medium", tone: "look", doc: 2 },
    ],
    docs: [
      { file: "Calder license.pdf", where: "Page 4 of 9", head: "7. Transfer", lines: ["{1|This license ends on a sale of Licensee unless Licensor agrees in writing.}", "Licensor may charge a transfer fee."] },
      { file: "Ashford guaranty.pdf", where: "Page 2 of 6", head: "3. Continuing Guaranty", lines: ["{2|This Guaranty remains in force until the Bank releases it in writing.}", "Payment of the loan does not by itself release the Guarantor."] },
      { file: "Orbit supply.pdf", where: "Page 16 of 16", head: "Signatures", lines: ["Orbit Components LLC", "{3|By: ____________________}", "Name and title to be completed at signing."] },
    ],
    done: "Download as a Word document",
  },
  closing: {
    tag: "Closing checklist",
    shows: "Items on a closing checklist, each with its status and the section of the agreement that requires it.",
    title: "Closing checklist",
    items: [
      { say: "Officer’s certificate", sub: "Seller", end: "Done", tone: "good" },
      { say: "Landlord’s consent", sub: "Seller", end: "Received", tone: "good" },
      { say: "Escrow deposit", sub: "Buyer", end: "Open", tone: "look" },
    ],
    docs: [{ file: "Purchase agreement.pdf", where: "Page 15 of 68", head: "2.4 Closing Deliveries", lines: ["At Closing, Seller shall deliver {1|a certificate signed by an officer of Seller}.", "Seller shall also deliver {2|the written consent of the Landlord} to the transfer of the Lease.", "{3|Buyer shall deposit $420,000 with the Escrow Agent.}"] }],
  },

  /* ---------- leases ---------- */
  abstract: {
    tag: "Key terms",
    shows: "Rent, term, renewal and repairs from a lease, each linked to the clause it comes from. Parking is not stated.",
    title: "Lease abstract",
    items: [
      { say: "Base rent", end: "$18,400 a month" },
      { say: "Term", end: "Ends Dec 31, 2027" },
      { say: "Repairs", end: "Tenant: interior" },
      { say: "Parking", end: "Not stated", tone: "look", none: "No parking terms were found in this lease." },
    ],
    docs: [{ file: LEASE, where: "Page 4 of 42", head: "3. Rent, Term and Repairs", lines: ["{1|Tenant shall pay Base Rent of $18,400 a month}, rising three percent (3%) each year.", "{2|The Term ends on December 31, 2027}, unless renewed under Section 4.", "{3|Tenant shall maintain the interior.} Landlord shall maintain the roof and structure."] }],
    done: "Download as a Word document",
  },
  reminder: reminder({ file: LEASE, where: "Page 5 of 42", head: "4.1 Renewal", ends: "Dec 31, 2027", notice: "Mar 31, 2027", first: "Dec 31, 2026", lines: ["{1|The Term ends on December 31, 2027.} Tenant may renew once for five years.", "To renew, {2|Tenant shall give written notice on or before March 31, 2027}.", "Notice given after that date has no effect."] }),
  "reminder-land": reminder({ file: "Hollis Ranch lease.pdf", where: "Page 7 of 26", head: "5. Development Period", ends: "Sep 30, 2027", notice: "Jul 1, 2027", first: "Apr 2, 2027", lines: ["{1|The Development Period ends on September 30, 2027.}", "Lessee may extend it once if {2|Lessee gives written notice on or before July 1, 2027}.", "Without that notice, the Lease ends with the Development Period."] }),
  "reminder-supply": reminder({ file: "Kessler Castings agreement.pdf", where: "Page 3 of 18", head: "2. Term and Renewal", ends: "Dec 31, 2027", notice: "Oct 2, 2027", first: "Jul 4, 2027", lines: ["{1|This Agreement ends on December 31, 2027} and renews each year for one more year.", "Buyer may prevent renewal by {2|written notice on or before October 2, 2027}.", "If no notice is given, the Agreement renews on the same terms."] }),
  "reminder-store": reminder({ file: "Lakefront Plaza lease.pdf", where: "Page 6 of 52", head: "4. Option to Extend", ends: "Jan 31, 2028", notice: "Aug 4, 2027", first: "May 6, 2027", lines: ["{1|The Term ends on January 31, 2028.}", "Tenant may extend the Term by {2|written notice on or before August 4, 2027}.", "The option ends if Tenant does not give notice by that date."] }),

  /* ---------- litigation ---------- */
  timeline: {
    tag: "Facts and chronology",
    shows: "Four events in date order. Each one opens the log, email or report it comes from.",
    title: "Chronology",
    items: [
      { say: "Driver reports soft brakes", end: "Jan 8" },
      { say: "Manager delays the repair", end: "Jan 9", tone: "look", doc: 1 },
      { say: "Crash on Mill Road", end: "Jan 12", doc: 2 },
      { say: "Brakes are replaced", end: "Jan 20", doc: 3 },
    ],
    docs: [
      CRASH_LOG,
      { file: "Email, K. Boyd.eml", where: "Jan 9, 4:12 PM", look: "email", head: "Truck 14", lines: ["{2|We cannot spare the truck this week. Book the brakes for the 20th.}", "Keep it on the Mill Road route until then."] },
      { file: "Police report.pdf", where: "Page 1 of 5", head: "Collision report", lines: ["{3|On January 12 at 7:40 AM, a truck struck a sedan on Mill Road.}", "The truck did not stop before the intersection."] },
      { file: "Repair invoice.pdf", where: "Page 1 of 1", head: "Invoice 2207", lines: ["{4|January 20. Front pads and rotors replaced.}", "Technician’s note: pads worn below the limit."] },
    ],
    done: "Download as a Word document",
  },
  depo: {
    tag: "Page and line",
    shows: "Admissions from a deposition. Each one opens the transcript at its page and line.",
    title: "Key admissions",
    items: [
      { say: "He was on a call when the light changed.", end: "42:7" },
      { say: "He was holding the phone.", end: "42:9" },
      { say: "He was driving at about 40.", end: "42:11" },
    ],
    docs: [{ file: "Marsh deposition.pdf", where: "Page 42 of 212", look: "court", lines: ["Q. Where was your phone?", "{1|A. I was on a call when the light changed.}", "Q. Were you holding it?", "{2|A. Yes, in my right hand.}", "Q. How fast were you driving?", "{3|A. About 40, I think.}"] }],
    done: "Download as a Word document",
  },
  conflict: {
    tag: "Conflicting accounts",
    shows: "Three sources that give different dates for the same event, each open at the words that conflict.",
    title: "When were the brakes reported?",
    items: [
      { say: "Repair log", end: "Jan 8" },
      { say: "Driver’s deposition", end: "Jan 10", tone: "look", doc: 1 },
      { say: "Manager’s email", end: "Jan 9", tone: "look", doc: 2 },
    ],
    docs: [
      CRASH_LOG,
      { file: "Marsh deposition.pdf", where: "Page 23 of 212", look: "court", lines: ["Q. When did you report the brakes?", "{2|A. I told them on the tenth.}", "Q. Are you certain of the date?", "A. I believe so."] },
      { file: "Email, K. Boyd.eml", where: "Jan 9, 4:12 PM", look: "email", head: "Truck 14", lines: ["{3|Marsh told me about the brakes this morning.}", "We cannot spare the truck this week."] },
    ],
    done: "On the list for a lawyer to resolve",
  },
  objection: {
    tag: "Responses and objections",
    shows: "A draft response to a discovery request. The objection, the answer and an open question each point to the request or the file.",
    title: "Response to Request 4",
    view: "letter",
    items: [
      { say: "Objection. The request is overbroad in time and scope." },
      { say: "Defendant will produce the repair records for Truck 14 from January 2024 onward.", doc: 1 },
      { say: "[CONFIRM: whether earlier records exist]", none: "No record in the file answers this. Ask the client.", doc: 1 },
    ],
    docs: [
      { file: "Requests for production.pdf", where: "Page 4 of 11", head: "Request 4", lines: ["Produce {1|all documents about any vehicle you have ever owned}, including repair records."] },
      { file: "Repair log.pdf", where: "Page 1 of 6", head: "Truck 14", lines: ["{2|Service history from January 2024 to January 2026.}", "Entries are listed by date and mileage."] },
    ],
    done: "Download in court format",
  },
  "court-response": {
    tag: "Court format",
    shows: "A discovery response on court paper, with the caption, the response and the blank signature line marked.",
    title: "Court format",
    items: [
      { say: "Caption", sub: "Court, parties and case number", end: "Added", tone: "good" },
      { say: "Numbered lines", sub: "California pleading paper", end: "Added", tone: "good" },
      { say: "Date and signature", sub: "Left blank for the lawyer", end: "To complete", tone: "look" },
    ],
    docs: [{ file: "Responses.docx", where: "Page 1 of 9", look: "court", lines: ["{1|SUPERIOR COURT OF CALIFORNIA}", "{1|Reyes v. Harbor Lane Freight LLC}", "", "{2|RESPONSE TO REQUEST NO. 4}", "Defendant objects that the request is", "overbroad in time and scope.", "", "{3|Dated: ______  By: __________}"] }],
    done: "Download as a Word document",
  },

  /* ---------- employment ---------- */
  flags: {
    tag: "Terms by state",
    shows: "Three terms in an employment agreement read for Ohio. Two are marked for a lawyer to verify.",
    title: "Employment agreement",
    ask: "She works in Ohio.",
    items: [
      { say: "Non-compete", sub: "Two years, with no area defined", end: "[VERIFY]", tone: "look" },
      { say: "Personal projects", sub: "Covers work done at home", end: "[VERIFY]", tone: "look" },
      { say: "Pay and title", sub: "Clear and complete", end: "No flag", tone: "good" },
    ],
    docs: [{ file: "Employment agreement.pdf", where: "Page 6 of 11", head: "8. Duties and Restrictions", lines: ["For two years after employment, {1|Employee shall not work for any competitor of the Company}.", "Employee assigns to the Company {2|all inventions, whenever and wherever made}.", "{3|Employee will serve as Operations Manager at a salary of $96,000.}"] }],
    done: "A lawyer confirms each point of law",
  },
  reply: {
    tag: "Draft reply",
    shows: "A draft reply to a severance offer. Each request opens the clause it responds to.",
    title: "Reply to the employer",
    view: "letter",
    items: [
      { say: "We request that the release be limited to claims before the signing date." },
      { say: "We also request 21 days to consider the offer, in place of five." },
      { say: "Please confirm that accrued vacation will be paid in addition to severance." },
    ],
    docs: [{ file: "Severance offer.pdf", where: "Page 2 of 4", head: "4. Release and Payment", lines: ["Employee releases all claims, {1|including claims that arise after signing}.", "Employee must accept this offer {2|within five (5) days}.", "{3|The Severance Payment is the only amount owed to Employee.}"] }],
    done: "You edit and send the reply",
  },
  "severance-steps": steps("Review a severance offer for the employer and list the risks.", ["Summarize the offer", "Check the release and deadlines", "List the risks for the employer"], "Severance review.docx", "Offer to R. Hale", ["{1|Twelve weeks of pay, with health coverage through June.}", "{2|The release is broad, and the time to consider the offer is five days.}", "{3|A short deadline may weaken the release. Consider a longer period.}"]),

  /* ---------- injury cases ---------- */
  gap: {
    tag: "Treatment timeline",
    shows: "Visits after a crash in date order, each linked to its record. A gap of 41 days is marked.",
    title: "Medical chronology",
    items: [
      { say: "Emergency room", end: "Mar 2" },
      { say: "Family doctor", end: "Mar 9", doc: 1 },
      { say: "No visits on file", end: "41 days", tone: "look", none: "No record was found between March 9 and April 19.", doc: 1 },
      { say: "Orthopedics", end: "Apr 19", doc: 2 },
    ],
    docs: [
      { file: "Sample ER record.pdf", where: "Page 1 of 8", head: "Emergency department", lines: ["{1|March 2. Patient seen after a motor vehicle collision.}", "Complaint: lower back pain. Discharged with instructions to follow up."] },
      { file: "Sample clinic note.pdf", where: "Page 1 of 2", head: "Office visit", lines: ["{2|March 9. Back pain continues. Referred to orthopedics.}", "Patient advised to rest and avoid lifting."] },
      { file: "Sample orthopedic note.pdf", where: "Page 1 of 3", head: "New patient visit", lines: ["{4|April 19. Pain now extends to the left leg. MRI ordered.}", "Patient to return when results are available."] },
    ],
  },
  missing: {
    tag: "Missing records",
    shows: "Records that the file refers to but does not contain, each open at the line that mentions them.",
    title: "Records to request",
    items: [
      { say: "MRI report", sub: "Coast Imaging", end: "No result", tone: "look" },
      { say: "Physical therapy notes", sub: "Bayside Therapy", end: "No visits", tone: "look" },
      { say: "Page 3 of the ER record", sub: "Harbor Hospital", end: "Skipped", tone: "look", doc: 1 },
    ],
    docs: [
      { file: "Sample orthopedic note.pdf", where: "Page 2 of 3", head: "Plan", lines: ["{1|MRI of the lumbar spine ordered at Coast Imaging.}", "{2|Refer to Bayside Therapy, twice a week for six weeks.}"] },
      { file: "Sample ER record.pdf", where: "Page 4 of 8", head: "Discharge", lines: ["{3|Continued from page 3.}", "Patient left on foot with a family member."] },
    ],
    done: "A request letter is drafted for each provider",
  },
  duplicate: {
    tag: "Possible duplicates",
    shows: "Medical bills in a list. Two have the same provider, date and amount, and each opens its statement.",
    title: "Medical bills",
    items: [
      { say: "Emergency room", sub: "Mar 2", end: "$4,180" },
      { say: "Orthopedics", sub: "Apr 19", end: "$420", doc: 1 },
      { say: "Orthopedics", sub: "Apr 19, possible duplicate", end: "$420", tone: "look", doc: 2 },
      { say: "MRI", sub: "Apr 28", end: "$2,150", doc: 3 },
    ],
    docs: [
      { file: "Sample ER bill.pdf", where: "Page 1 of 2", head: "Statement of charges", lines: ["Date of service 03/02.", "{1|Emergency department visit   $4,180.00}"] },
      { file: "Sample clinic bill.pdf", where: "Page 1 of 1", head: "Statement 1108", lines: ["Date of service 04/19.", "{2|New patient visit   $420.00}"] },
      { file: "Sample clinic reminder.pdf", where: "Page 1 of 1", head: "Second notice, statement 1108", lines: ["Date of service 04/19.", "{3|New patient visit   $420.00}"] },
      { file: "Sample imaging bill.pdf", where: "Page 1 of 1", head: "Statement of charges", lines: ["Date of service 04/28.", "{4|MRI, lumbar spine   $2,150.00}"] },
    ],
    done: "Your team decides what to exclude",
  },
  check: {
    tag: "Items to check",
    shows: "Three facts compared with their source pages. One amount does not match and is marked for review.",
    title: "Facts to review",
    items: [
      { say: "Orthopedic visit", sub: "Listed as $240", end: "Check this", tone: "look" },
      { say: "Date of visit", sub: "April 19", end: "Matches", tone: "good" },
      { say: "Provider", sub: "Bayside Orthopedics", end: "Matches", tone: "good" },
    ],
    docs: [{ file: "Sample clinic bill.pdf", where: "Page 1 of 1", head: "Statement 1108", lines: ["{3|Bayside Orthopedics}", "{2|Date of service 04/19}", "New patient visit   {1|$420.00}"] }],
    done: "Corrections are retained",
  },
  demand: {
    tag: "Cited support",
    shows: "A section of a demand letter. Each statement opens the medical record or bill that supports it.",
    title: "Demand letter, section 3",
    view: "letter",
    items: [
      { say: "Ms. Reyes was treated in the emergency room after the crash." },
      { say: "An MRI showed a disc herniation at L4-L5.", doc: 1 },
      { say: "The charge for the MRI was $2,150.", doc: 2 },
    ],
    docs: [
      { file: "Sample ER record.pdf", where: "Page 1 of 8", head: "Emergency department", lines: ["{1|March 2. Patient seen after a motor vehicle collision.}", "Complaint: lower back pain."] },
      { file: "Sample MRI report.pdf", where: "Page 1 of 2", head: "Findings", lines: ["{2|Disc herniation at L4-L5 with contact on the left nerve root.}", "No fracture is seen."] },
      { file: "Sample imaging bill.pdf", where: "Page 1 of 1", head: "Statement of charges", lines: ["Date of service 04/28.", "{3|MRI, lumbar spine   $2,150.00}"] },
    ],
    done: "Download with or without sources",
  },
  confirm: {
    tag: "Open questions",
    shows: "A demand letter section with two cited facts, and one missing detail marked for the team to confirm.",
    title: "Injuries and treatment",
    view: "letter",
    items: [
      { say: "An MRI showed a disc herniation at L4-L5." },
      { say: "Her doctor advised her to stay off work.", doc: 1 },
      { say: "She was away from work for [CONFIRM: time off work].", none: "No record states how long she was away. Ask your client.", doc: 1 },
    ],
    docs: [
      { file: "Sample MRI report.pdf", where: "Page 1 of 2", head: "Findings", lines: ["{1|Disc herniation at L4-L5 with contact on the left nerve root.}", "No fracture is seen."] },
      { file: "Sample orthopedic note.pdf", where: "Page 3 of 3", head: "Instructions", lines: ["{2|Patient to remain off work until the next visit.}", "Return in three weeks."] },
    ],
    done: "Your team approves each section",
  },

  /* ---------- who can open a matter ---------- */
  wall: wall("Reyes matter", "Strategy memo.docx", "Page 1 of 4", "Settlement position", ["Privileged and confidential.", "This memo sets out the opening position and the range the client has approved."]),
  "wall-deal": wall("Project Alder data room", "Offer letter.pdf", "Page 1 of 6", "Offer to acquire", ["Strictly confidential.", "This letter sets out the price and terms on which Buyer proposes to acquire the Company."]),
  "wall-case": wall("Harbor Lane case", "Chronology.docx", "Page 1 of 7", "Events in date order", ["Prepared for counsel.", "Jan 8. Driver reports soft brakes. Jan 9. The repair is delayed."]),
  "wall-privilege": wall("Privileged files", "Client interview.docx", "Page 1 of 3", "Notes of interview", ["Attorney-client privileged.", "These notes record what the client told counsel before responses were prepared."]),
  "wall-pay": wall("Executive hire matter", "Pay schedule.xlsx", "Sheet 1", "Salary and bonus", ["Confidential.", "Base salary, signing bonus and equity for the incoming operations manager."]),
  "wall-severance": wall("Hale severance matter", "Severance offer.pdf", "Page 1 of 4", "Terms of separation", ["Confidential.", "This offer sets out the payment, benefits and release proposed by the Company."]),

  /* ---------- industries ---------- */
  land: compare("Site by site", "Solar land leases", "Who removes the equipment?", [
    { name: "Hollis Ranch", end: "Our client", tone: "look", where: "Page 9 of 26", head: "14. Removal", line: "{1|Lessee will remove all equipment within twelve months} after the Lease ends.", rest: "Lessee will restore the land to its prior condition." },
    { name: "Dry Creek", end: "Landowner", tone: "good", where: "Page 12 of 31", head: "17. End of Term", line: "{2|Equipment left on the land becomes the property of Landowner}, who may remove it.", rest: "Landowner may not charge Lessee for removal." },
    { name: "Sutter Mesa", end: "Not stated", tone: "look", where: "Page 8 of 22", head: "12. End of Term", none: "No removal duty was found in this lease.", rest: "On the last day of the Term, Lessee shall return possession of the land to Landowner." },
  ]),
  breach: compare("Vendor by vendor", "Vendor privacy agreements", "How soon must each vendor report a breach?", [
    { name: "Harbor Lab", end: "5 days", tone: "good", where: "Page 2 of 7", head: "3. Notice", line: "Vendor will report a breach {1|within five days of discovery}.", rest: "The report will list the records involved." },
    { name: "Clearpath Billing", end: "60 days", tone: "stop", where: "Page 3 of 9", head: "2. Reporting", line: "Vendor will report a breach {2|within sixty days}.", rest: "Vendor will cooperate with any investigation." },
    { name: "Tern Records", end: "Not stated", tone: "look", where: "Page 2 of 5", head: "4. Security", none: "No reporting deadline was found in this agreement.", rest: "Vendor will use reasonable safeguards to protect the information it receives." },
  ]),
  debt: compare("Loan limits", "Loan agreements", "What is the limit on new debt?", [
    { name: "Ashford Bank", end: "3.5 × EBITDA", tone: "look", where: "Page 31 of 88", head: "7.1 Leverage", line: "Total debt {1|shall not exceed 3.5 times EBITDA} at the end of any quarter.", rest: "Borrower shall deliver a certificate each quarter." },
    { name: "Tidewater", end: "$2,000,000", tone: "look", where: "Page 12 of 40", head: "2. Debt", line: "Borrower will not take on {2|new debt above $2,000,000 without consent}.", rest: "Trade payables are not counted as debt." },
    { name: "Merritt Capital", end: "No limit found", tone: "look", where: "Page 9 of 27", head: "5. Covenants", none: "No limit on new debt was found in this agreement.", rest: "Borrower shall keep its property insured and shall pay its taxes when due." },
  ]),
  training: compare("Data and AI terms", "Customer agreements", "Can the customer’s data train AI models?", [
    { name: "Beckett Airlines", end: "Allowed", tone: "good", where: "Page 6 of 18", head: "5. Data Use", line: "Provider {1|may use Customer Data to train and improve its models}.", rest: "Provider will remove personal details first." },
    { name: "Delmar Schools", end: "Consent first", tone: "look", where: "Page 4 of 12", head: "2. Customer Data", line: "Provider may use Customer Data for training {2|only with Customer’s written consent}.", rest: "Customer may withdraw its consent at any time." },
    { name: "Arden Health", end: "Not allowed", tone: "stop", where: "Page 8 of 21", head: "6. Restrictions", line: "Provider {3|shall not use Customer Data to train any model}.", rest: "This restriction survives the end of the Agreement." },
  ]),
  price: compare("Supplier by supplier", "Supply agreements", "When can each supplier raise its prices?", [
    { name: "Orbit Components", end: "Once a year", tone: "good", where: "Page 5 of 16", head: "4. Price", line: "Supplier may adjust its prices {1|once in each calendar year}.", rest: "Supplier shall give sixty days’ notice of any change." },
    { name: "Kessler Castings", end: "At any time", tone: "stop", where: "Page 2 of 18", head: "1. Price", line: "Supplier {2|may raise its prices at any time}.", rest: "New prices apply to orders placed after the change." },
    { name: "Merrow Metals", end: "Fixed", tone: "good", where: "Page 3 of 14", head: "3. Price", line: "The prices in Schedule A {3|are fixed for the Term}.", rest: "Freight is charged at cost." },
  ]),
  sales: compare("Store by store", "Store leases", "Which stores pay rent on sales?", [
    { name: "Lakefront Plaza", end: "6% over $1.5M", tone: "look", where: "Page 8 of 52", head: "3. Percentage Rent", line: "Tenant will pay {1|six percent of annual sales above $1,500,000}.", rest: "Tenant shall report its sales each quarter." },
    { name: "Orchard Street", end: "None", tone: "good", where: "Page 5 of 34", head: "2. Rent", line: "{2|Tenant pays Base Rent only.} No rent is based on sales.", rest: "Base Rent is due on the first day of each month." },
    { name: "Maple Mall", end: "5% over $900K", tone: "look", where: "Page 7 of 48", head: "4. Percentage Rent", line: "Tenant will pay {3|five percent of annual sales above $900,000}.", rest: "Online sales are not counted." },
  ]),
  "rule-energy": rule("solar projects", "This rule changes the reports that owners of solar projects must file each year.", [
    { name: "Hollis Ranch", where: "Page 11 of 26", head: "16. Compliance", lines: ["{2|Lessee shall file all federal reports that apply to solar projects.}", "Lessee shall give Lessor a copy of each report."] },
    { name: "Vega North", where: "Page 13 of 29", head: "15. Legal Changes", lines: ["{3|If the law on solar projects changes, the parties shall meet within thirty days.}", "Neither party may end the Lease for that reason alone."] },
  ]),
  "rule-health": rule("data privacy", "This rule changes how organizations must report the loss of private health data.", [
    { name: "Clearpath Billing", where: "Page 3 of 9", head: "2. Reporting", lines: ["{2|Vendor will report the loss of private data as the law requires.}", "Vendor will cooperate with any investigation."] },
    { name: "Harbor Lab", where: "Page 5 of 7", head: "6. Changes in Law", lines: ["{3|The parties will amend this Agreement if data privacy rules change.}", "Each party will act promptly and in good faith."] },
  ]),
  "rule-finance": rule("bank lending", "This rule changes the records that lenders must keep for commercial loans.", [
    { name: "Ashford Bank", where: "Page 52 of 88", head: "10.4 Records", lines: ["{2|Borrower shall provide any record that lending rules require the Bank to keep.}", "Borrower shall respond within ten business days."] },
    { name: "Tidewater", where: "Page 28 of 40", head: "9. Changes in Law", lines: ["{3|Lender may pass on costs that result from a change in lending rules.}", "Lender shall explain any such cost in writing."] },
  ]),
} satisfies Record<string, Proof>;

export type ProofName = keyof typeof PROOFS;
