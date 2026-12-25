import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";
import type { Move } from "@/components/home/demos/Guide";
import type { UseSlug } from "@/lib/use-cases";
import { AGREEMENT, CHRONOLOGY, CONSENTS, LIMITS, runMoves, SEVERANCE } from "./areas";
import { AreaDemo } from "./demos/AreaDemo";
import { ReadDemo, type Reading } from "./demos/ReadDemo";
import type { Extra } from "./extras";
import { SCANS, type PlatformContent } from "./pages";

const NDA: Job = {
  file: "NDA: Orbit and Calder",
  steps: ["Key terms", "Risks and suggested edits"],
  result: [
    { name: "Risks", rows: [["High: confidentiality obligations are perpetual", "§ 5"], ["High: oral information is covered without written confirmation", "§ 1"], ["Medium: two-year restriction on hiring employees", "§ 7"]] },
    { name: "Key terms", rows: [["Mutual, signed March 3, 2026", "p. 1"], ["Delaware law applies", "§ 11"], ["Residual knowledge: Not stated", ""]] },
  ],
};

const PURCHASE: Job = {
  file: "Asset purchase agreement: Orbit",
  steps: ["Deal summary", "Buyer issues list"],
  result: [
    { name: "Buyer issues", rows: [["Seller’s representations expire six months after closing", "§ 9.1"], ["No recovery for the first $150,000 of losses", "§ 9.4"], ["No price adjustment if a key customer is lost", "§ 2.6"]] },
    { name: "Deal summary", rows: [["Price: $4,200,000, paid in cash at closing", "§ 2.1"], ["Escrow: $420,000 for 18 months", "§ 2.3"], ["Non-compete: Not stated", ""]] },
  ],
};

const DILIGENCE: Job = {
  file: "Orbit data room",
  steps: ["Issues by document", "Issues list"],
  result: [
    { name: "High risk", rows: [["The main software license ends if Orbit is sold", "Calder license, p. 7"], ["A guaranty of the old lease was never released", "Guaranty, p. 2"]] },
    { name: "Medium risk", rows: [["The supply contract has no signature from Harbor", "Harbor supply, p. 18"], ["Two contractors never assigned their work", "Contractor file, p. 4"]] },
    { name: "Missing documents", rows: [["2025 insurance certificates", "Named in the lease, p. 12"], ["Second amendment to the supply contract", "Harbor supply, p. 1"]] },
  ],
};

const DISCOVERY: Job = {
  file: "First set of requests: Reyes v. Harbor Lane",
  steps: ["Request list", "Draft responses"],
  result: [
    { name: "Request 4", rows: [["Overbroad: requests all vehicles ever owned", ""], ["Produce the truck’s repair records from 2024 onward", ""], ["[CONFIRM] the date the truck was purchased", ""]] },
    { name: "Request 7", rows: [["Privileged: requests communications with counsel", ""], ["Withheld emails to be listed on a privilege log", ""]] },
  ],
};

const LEASE: Job = {
  file: "12 Harbor St lease",
  steps: ["Lease abstract"],
  result: [
    { name: "Financial", rows: [["Base rent: $18,400 a month, up 3% each year", "§ 4.1"], ["Deposit: $36,800", "§ 4.6"], ["Taxes and insurance: tenant pays 22%", "§ 4.4"]] },
    { name: "Dates", rows: [["Starts January 1, 2025", "§ 3.1"], ["Ends December 31, 2029", "§ 3.1"], ["One option to renew for five years", "§ 3.2"]] },
    { name: "Unusual clauses", rows: [["Tenant replaces the roof if it fails", "§ 6.2"], ["Parking: Not stated", ""]] },
  ],
};

const READ: Record<UseSlug, Reading> = {
  "nda-review": {
    name: "NDA: Orbit and Calder",
    label: "Risks for the receiving party",
    sheets: [
      {
        file: "Mutual nondisclosure agreement",
        lines: [
          { no: "1", text: "Confidential Information means all information shared by either party, in any form, whether or not marked." },
          { no: "3", text: "Recipient may share it with employees who need to know." },
          { no: "5", text: "These duties continue forever." },
          { no: "7", text: "For two years, neither party will hire any employee of the other." },
        ],
      },
    ],
    finds: [
      { title: "Unlimited definition of confidential information", tag: "High", at: "Section 1", on: [0, 0], why: "The definition covers unmarked and oral information, so the recipient cannot readily identify what must be protected.", next: { say: "View suggested wording", swap: true, text: "Confidential Information means information marked confidential, or confirmed in writing as confidential within 30 days." } },
      { title: "Perpetual obligations", tag: "High", at: "Section 5", on: [0, 2], why: "Perpetual obligations are difficult to administer. A fixed term is common, with a separate rule for trade secrets.", next: { say: "View suggested wording", swap: true, text: "These duties end three years after disclosure, except for trade secrets." } },
      { title: "Broad restriction on hiring", tag: "Medium", at: "Section 7", on: [0, 3], why: "The clause would prevent hiring a person who responds to a public advertisement. An exception is commonly requested.", next: { say: "View suggested wording", swap: true, text: "For one year, neither party will solicit the other’s employees. General job ads are allowed." } },
    ],
  },
  "purchase-agreement-review": {
    name: "Asset purchase agreement: Orbit",
    label: "Issues for the buyer",
    sheets: [
      {
        file: "Article 9, Indemnification",
        lines: [
          { no: "9.1", text: "Seller’s representations survive for six months after Closing." },
          { no: "9.3", text: "Seller’s total liability will not exceed $420,000." },
          { no: "9.4", text: "Buyer may not recover any Loss until Losses exceed $150,000, and then only the excess." },
          { no: "9.6", text: "The escrow is Buyer’s only source of recovery." },
        ],
      },
    ],
    finds: [
      { title: "Short survival period", tag: "First", at: "Section 9.1", on: [0, 0], why: "Six months may expire before the first full audit, when accounting issues are most likely to be identified.", next: { say: "View suggested wording", swap: true, text: "Seller’s representations survive for 18 months after Closing, and tax representations until 60 days after the limitations period." } },
      { title: "High deductible", tag: "Second", at: "Section 9.4", on: [0, 2], why: "The buyer absorbs the first $150,000 of losses. A tipping basket would allow recovery from the first dollar once the threshold is met.", next: { say: "View suggested wording", swap: true, text: "Once Losses exceed $42,000, Buyer may recover all Losses from the first dollar." } },
      { title: "Recovery limited to the escrow", tag: "Third", at: "Section 9.6", on: [0, 3], why: "As drafted, the limit could extend to claims for fraud. Buyers commonly request an exception.", next: { say: "View suggested wording", swap: true, text: "The escrow is Buyer’s only source of recovery, except for fraud." } },
    ],
  },
  "change-of-control-review": {
    name: "Orbit data room",
    label: "3 contracts",
    sheets: [
      { file: "Harbor supply agreement", lines: [{ no: "14.1", text: "Neither party may assign this Agreement without written consent." }, { no: "14.2", text: "A merger of Supplier, or a sale of most of its shares, is an assignment under Section 14.1." }, { no: "14.3", text: "Customer may terminate on 30 days’ notice if Supplier breaches this Article." }] },
      { file: "Pine Rd services agreement", lines: [{ no: "10", text: "Either party may terminate on 60 days’ notice." }, { no: "11", text: "This Agreement may not be assigned by operation of law or otherwise." }, { no: "12", text: "This Agreement binds permitted successors." }] },
      { file: "Office lease", lines: [{ no: "17.1", text: "Tenant may not assign this Lease without Landlord’s consent." }, { no: "17.4", text: "A transfer of control of Tenant needs no consent if its net worth stays the same or higher." }, { no: "17.5", text: "Tenant shall give notice within 10 days after any such transfer." }] },
    ],
    finds: [
      { title: "Harbor supply", tag: "Consent needed", at: "Section 14.2", on: [0, 1], why: "The agreement treats a share sale as an assignment. Without consent, Harbor could terminate on 30 days’ notice.", next: { say: "Recommended action", text: "Request written consent from Harbor at an early stage of the transaction." } },
      { title: "Pine Rd services", tag: "Unclear", at: "Section 11", on: [1, 1], why: "The clause restricts assignment by operation of law but does not address a sale of shares. The effect depends on the deal structure and state law.", next: { say: "Recommended action", text: "A lawyer should review this clause against the proposed deal structure." } },
      { title: "Office lease", tag: "Notice only", at: "Section 17.4", on: [2, 1], why: "Consent is not required if the tenant’s net worth is maintained. Notice is still due after closing.", next: { say: "Recommended action", text: "Confirm the net worth test and add the 10-day notice to the closing checklist." } },
    ],
  },
  "diligence-issues-lists": {
    name: "Orbit data room",
    label: "By risk",
    sheets: [
      { file: "Calder software license, page 7", lines: [{ no: "9.1", text: "This license ends if control of Licensee changes without Calder’s written consent." }, { no: "9.2", text: "Licensee shall then delete all copies of the Software." }, { no: "9.3", text: "Fees already paid are not refunded." }] },
      { file: "Lease guaranty, page 2", lines: [{ no: "2", text: "Guarantor promises payment of all rent under the Dock Ln lease." }, { no: "3", text: "This Guaranty continues until released by Landlord in writing." }, { no: "4", text: "Guarantor waives notice of default." }] },
      { file: "Harbor supply agreement, page 18", lines: [{ no: "By", text: "Orbit Parts Inc.: R. Doyle, President" }, { no: "By", text: "Harbor Marine LLC: ____________" }, { no: "Date", text: "June 9, 2023" }] },
    ],
    finds: [
      { title: "Software license terminates on a sale", tag: "High", at: "Page 7", on: [0, 0], why: "The company’s warehouse depends on this software. Termination at closing could interrupt operations.", next: { say: "Suggested action", text: "Request written consent from Calder, or negotiate a new license effective at closing." } },
      { title: "Outstanding lease guaranty", tag: "High", at: "Page 2", on: [1, 1], why: "The company has vacated Dock Ln, but the data room contains no release. A rent liability may remain.", next: { say: "Suggested action", text: "Request the landlord’s written release from the seller." } },
      { title: "Unsigned agreement", tag: "Medium", at: "Page 18", on: [2, 1], why: "The signature line for Harbor is blank. A signed copy may exist outside the data room.", next: { say: "Suggested action", text: "Request the signed page or written confirmation from Harbor." } },
    ],
  },
  "deposition-digests": {
    name: "Deposition of T. Marsh",
    label: "212 pages",
    sheets: [
      { file: "Transcript, page 42", lines: [{ no: "6", text: "Q. Where was your phone?" }, { no: "7", text: "A. I was on a call when the light changed." }, { no: "8", text: "Q. Were you holding it?" }, { no: "9", text: "A. Yes." }] },
      { file: "Transcript, page 38", lines: [{ no: "13", text: "Q. How fast were you driving?" }, { no: "14", text: "A. Maybe 40. It could have been a bit more." }, { no: "15", text: "Q. And the limit was 35?" }, { no: "16", text: "A. Yes." }] },
      { file: "Transcript, page 51", lines: [{ no: "6", text: "Q. What did you do after the crash?" }, { no: "7", text: "A. I called the office." }, { no: "8", text: "Q. Before you called 911?" }, { no: "9", text: "A. I don’t recall the order." }] },
    ],
    finds: [
      { title: "Call in progress at the time of the crash", tag: "Admission", at: "42:7", on: [0, 1], why: "The digest preserves the witness’s exact words for use as an admission.", next: { say: "Suggested follow-up", text: "Request phone records for the relevant hour." } },
      { title: "Speed above the posted limit", tag: "Admission", at: "38:14", on: [1, 1], why: "The witness confirms a limit of 35 in the following answer, so the two are presented together.", next: { say: "Suggested follow-up", text: "Compare the testimony with any speed data recorded by the truck." } },
      { title: "Uncertain sequence of calls", tag: "Evasive", at: "51:9", on: [2, 3], why: "The witness recalls calling the office but does not recall whether the call preceded 911.", next: { say: "Suggested follow-up", text: "Obtain the 911 log and call records to establish the sequence." } },
    ],
  },
  "case-chronologies": {
    name: "Marsh case files",
    label: "4 files",
    sheets: [
      { file: "Repair log, page 2", lines: [{ no: "Jan 3", text: "Oil and filters changed." }, { no: "Jan 8", text: "Driver reports soft brakes. No parts in stock." }, { no: "Jan 20", text: "Brake pads and line replaced." }] },
      { file: "Email to the yard, page 1", lines: [{ no: "From", text: "R. Doyle" }, { no: "Date", text: "January 9, 2026" }, { no: "Text", text: "Marsh says the brakes are soft. It can wait until Monday." }] },
      { file: "Police report, page 1", lines: [{ no: "Date", text: "January 12, 2026" }, { no: "Time", text: "6:10 p.m." }, { no: "Place", text: "Mill Road at Harbor Street" }] },
    ],
    finds: [
      { title: "Driver reports soft brakes", tag: "Jan 8", at: "Repair log, p. 2", on: [0, 1], why: "This is the earliest reference to the defect in the file, four days before the crash.", next: { say: "View the conflict", text: "The driver’s deposition gives January 10 (23:4). Both dates appear in the list of conflicts." } },
      { title: "Manager defers the repair", tag: "Jan 9", at: "Email, p. 1", on: [1, 2], why: "The email establishes that the manager knew of the defect and deferred the repair.", next: { say: "View the people involved", text: "R. Doyle, manager. T. Marsh, driver." } },
      { title: "Crash on Mill Road", tag: "Jan 12", at: "Police report, p. 1", on: [2, 1], why: "The police report and the 911 log describe the same event, so they are combined in one entry with two sources.", next: { say: "View the conflict", text: "The 911 log records a call at 5:50 p.m., 20 minutes before the time in the police report." } },
    ],
  },
  "discovery-responses": {
    name: "First set of requests",
    label: "Reyes v. Harbor Lane",
    sheets: [
      {
        file: "Requests for production, page 3",
        lines: [
          { no: "4", text: "All documents about any vehicle you have ever owned." },
          { no: "5", text: "The driver’s logs for January 2026." },
          { no: "6", text: "All insurance policies that may cover this claim." },
          { no: "7", text: "All emails about the crash, including emails with your lawyers." },
        ],
      },
    ],
    finds: [
      { title: "Request 4: all vehicles", tag: "Overbroad", at: "Page 3", on: [0, 0], why: "The request has no time limit and extends to vehicles unrelated to the crash.", next: { say: "View the draft response", text: "“Defendant objects that this request is overbroad in time and scope. Defendant will produce the truck’s repair records from 2024 onward and is withholding earlier records. [CONFIRM: date the truck was bought]”" } },
      { title: "Request 5: driver’s logs", tag: "Respond", at: "Page 3", on: [0, 1], why: "The request is narrow and relevant. No objection is suggested.", next: { say: "View the draft response", text: "“Defendant will produce the driver’s logs for January 2026. [CONFIRM: paper or electronic]”" } },
      { title: "Request 7: communications with counsel", tag: "Privileged", at: "Page 3", on: [0, 3], why: "The request is proper in part. Communications with counsel are privileged.", next: { say: "View the draft response", text: "“Defendant objects to producing privileged communications with counsel. Defendant will produce the remaining emails and provide a privilege log.”" } },
    ],
  },
  "lease-abstracts": {
    name: "12 Harbor St lease",
    label: "42 pages",
    sheets: [
      { file: "Lease, page 5", lines: [{ no: "3.1", text: "The Term begins January 1, 2025 and ends December 31, 2029." }, { no: "3.2", text: "Tenant may renew once for five years by notice given at least 180 days before the Term ends." }, { no: "4.1", text: "Base Rent is $18,400 a month and rises three percent each January." }] },
      { file: "Lease, page 14", lines: [{ no: "6.1", text: "Landlord maintains the parking lot and outside walls." }, { no: "6.2", text: "Tenant shall repair and, if needed, replace the roof." }, { no: "6.3", text: "Tenant shall keep a service contract for the heating system." }] },
    ],
    finds: [
      { title: "Renewal: one option, five years", tag: "Notice", at: "Section 3.2", on: [0, 1], why: "The abstract records the option, its length and the notice requirement.", next: { say: "Calculate the date", text: "Counting back 180 days from December 31, 2029 gives July 4, 2029. Confirm the date against the lease and any amendments." } },
      { title: "Tenant responsible for roof replacement", tag: "Unusual", at: "Section 6.2", on: [1, 1], why: "Tenants commonly repair a roof but do not always replace it. The cost may be significant, so the clause is listed as unusual.", next: { say: "Question for the client", text: "What is the age of the roof, and when was it last inspected?" } },
      { title: "Annual rent increase of 3%", tag: "Financial", at: "Section 4.1", on: [0, 2], why: "The increase is fixed and does not depend on an index.", next: { say: "Calculate next year’s rent", text: "Base rent of $18,400 a month increases to $18,952 in the first January after commencement." } },
    ],
  },
  "employment-agreement-review": {
    name: "Employment agreement: Cole",
    label: "Works in Ohio",
    sheets: [
      {
        file: "Employment agreement",
        lines: [
          { no: "3", text: "Salary is $142,000. Any bonus is at the Company’s discretion." },
          { no: "8", text: "For two years after leaving, Employee will not work for any competitor." },
          { no: "10", text: "The Company owns every idea Employee has while employed." },
          { no: "12", text: "Disputes go to arbitration, and Employee pays half the cost." },
        ],
      },
    ],
    finds: [
      { title: "Unrestricted non-compete", tag: "[VERIFY]", at: "Section 8", on: [0, 1], why: "The clause does not define a territory or type of work. Enforceability varies by state, so current Ohio law must be confirmed.", next: { say: "View suggested wording", swap: true, text: "For one year after leaving, Employee will not do similar work for a direct competitor within 25 miles of the office." } },
      { title: "Broad assignment of ideas", tag: "[VERIFY]", at: "Section 10", on: [0, 2], why: "The clause extends to personal projects unrelated to employment. Some states limit provisions of this kind.", next: { say: "View suggested wording", swap: true, text: "The Company owns ideas that relate to its business or are made with its time or equipment." } },
      { title: "Shared arbitration costs", tag: "[VERIFY]", at: "Section 12", on: [0, 3], why: "Requiring the employee to pay half of the arbitration costs may affect the enforceability of the clause.", next: { say: "View suggested wording", swap: true, text: "Disputes go to arbitration, and the Company pays the arbitrator’s fees." } },
    ],
  },
  "severance-review": {
    name: "Severance offer: Cole",
    label: "For the employee",
    sheets: [
      {
        file: "Separation agreement",
        lines: [
          { no: "2", text: "The Company will pay 12 weeks of salary, 60 days after signing." },
          { no: "4", text: "Employee releases all claims, including claims that arise after signing." },
          { no: "6", text: "Employee has five days to sign." },
          { no: "9", text: "Employee will not say anything negative about the Company." },
        ],
      },
    ],
    finds: [
      { title: "Release of future claims", tag: "Concern", at: "Section 4", on: [0, 1], why: "The release extends to claims that have not yet arisen.", next: { say: "View the draft reply", text: "“We request that the release be limited to claims arising before the signing date.”" } },
      { title: "Short review period", tag: "Concern", at: "Section 6", on: [0, 2], why: "Five days leaves limited time for advice. Federal law sets longer review periods for age claims by employees aged 40 or over, so confirm which apply.", next: { say: "View the draft reply", text: "“Ms. Cole requests 21 days to review the agreement.”" } },
      { title: "One-sided non-disparagement", tag: "Concern", at: "Section 9", on: [0, 3], why: "The company gives no equivalent undertaking, which may affect future references.", next: { say: "View the draft reply", text: "“We request that this section apply to both parties, with a neutral reference.”" } },
    ],
  },
};

/** Look at the second finding, open what to do about it, then the third. */
const readMoves = (second: string, open: string, third: string): Move[] => [
  { say: second, click: ".u-finds button:nth-of-type(2)", hold: 2600 },
  { say: open, click: ".u-next", hold: 3200 },
  { say: third, click: ".u-finds button:nth-of-type(3)", hold: 2600 },
  { say: "View the recommendation", click: ".u-next", hold: 3200 },
];

export const CASE_CONTENT: Record<UseSlug, PlatformContent> = {
  "nda-review": {
    title: "AI NDA review for law firms and legal teams · Whitlock",
    description: "Whitlock summarizes the key terms of an NDA, rates each risk and suggests revised wording, with a section reference for every finding.",
    h1: "NDA review",
    lede: "Whitlock summarizes the key terms, identifies one-sided provisions and suggests revised wording, with a section reference for each finding.",
    demo: <ReadDemo doc={READ["nda-review"]} />,
    moves: readMoves("Review the duration", "View suggested wording", "Review the hiring clause"),
    outcome: "redline",
    how: [
      { title: "Add the NDA", text: "Select a file from a Vault or paste the text." },
      { title: "Review the findings", text: "Read the key terms and the risks, rated and referenced by section." },
      { title: "Finalize the edits", text: "Accept the wording you agree with and return the draft." },
    ],
    pointsTitle: "From first review to signed agreement",
    points: [
      { clip: "redline", title: "Tracked changes in Word", text: "Apply accepted edits in Word as tracked changes, with the reason recorded beside each one." },
      { clip: "verify", title: "Review of signed NDAs", text: "Use a review table to compare terms such as duration and governing law across existing agreements." },
      { clip: "build", title: "Firm-specific standards", text: "The standard workflow represents the receiving party. Edit the instructions to reflect your position and save the version." },
    ],
    second: { title: "The NDA review workflow", text: "The first step extracts the key terms. The second assesses the risks and suggests edits.", demo: <WorkflowDemo job={NDA} />, moves: runMoves("Review the risks", "Review key terms") },
    faq: [
      { q: "Can Whitlock apply our own NDA standards?", a: "Yes. In Word, Whitlock can review an agreement against your firm’s playbook. You can also add your requirements to the workflow steps." },
      { q: "Are both one-way and mutual NDAs supported?", a: "Yes. For a one-way NDA, confirm that the instructions name the party you represent." },
      { q: "How are missing terms reported?", a: "The summary lists them as “Not stated”, so that omissions can be considered in the review." },
      SCANS,
    ],
    related: ["redlining-and-matter-email", "document-review-matrix", "practice-workflows"],
  },

  "purchase-agreement-review": {
    title: "AI purchase agreement review for buyers · Whitlock",
    description: "Whitlock summarizes stock and asset purchase agreements and lists the principal buyer issues, with section references and suggested changes.",
    h1: "Purchase agreement review",
    lede: "Whitlock presents the deal terms in one table and identifies the principal issues for the buyer, with section references and suggested changes.",
    demo: <ReadDemo doc={READ["purchase-agreement-review"]} />,
    moves: readMoves("Review the deductible", "View the suggested change", "Review the recovery limit"),
    outcome: "list",
    how: [
      { title: "Add the agreement", text: "Select the draft from the Vault for the transaction." },
      { title: "Review the summary and issues", text: "Read the deal terms, followed by the buyer’s issues in order of importance." },
      { title: "Prepare your response", text: "Adapt the suggested changes to your client’s priorities." },
    ],
    pointsTitle: "Support from first draft to closing",
    points: [
      { clip: "terms", title: "Deal summary", text: "Review price, escrow, closing conditions, cap and basket in one table, with the section for each term." },
      { clip: "redline", title: "Negotiation edits", text: "Apply accepted changes in Word, with the reason for each recorded in a comment." },
      { clip: "closing", title: "Closing checklist", text: "List the consents, certificates and payments the agreement requires, with the responsible party." },
    ],
    second: { title: "Summary and issues list", text: "A single run produces the deal summary and a ranked list of issues for discussion with the client.", demo: <WorkflowDemo job={PURCHASE} />, moves: runMoves("Review the issues", "Review the summary") },
    faq: [
      { q: "Can the review represent the seller?", a: "Yes. Edit the issues step to name the seller and save your version. The deal summary applies to either side." },
      { q: "Are stock and asset purchases both supported?", a: "Yes. The summary identifies the structure of the transaction." },
      { q: "Are the schedules included?", a: "Schedules are reviewed only if they are part of the selected file. Combine them with the agreement, or ask about them in the same Vault." },
      { q: "Does this replace a full review?", a: "No. It supports the lawyer’s review. Read the relevant sections and defined terms before relying on a finding." },
    ],
    related: ["work-product-drafting", "redlining-and-matter-email", "matter-intelligence"],
  },

  "change-of-control-review": {
    title: "AI change-of-control review for M&A · Whitlock",
    description: "Whitlock reviews every contract in a transaction for change-of-control, assignment and consent terms, and lists those that require consent.",
    h1: "Change-of-control review",
    lede: "Whitlock reviews each contract for assignment and change-of-control provisions, quotes the clause and identifies where consent is required.",
    demo: <ReadDemo doc={READ["change-of-control-review"]} />,
    moves: readMoves("Review the unclear clause", "View the recommendation", "Review the lease"),
    outcome: "table",
    how: [
      { title: "Add the contracts", text: "Place the contracts and their amendments in one Vault." },
      { title: "Review the classification", text: "Read the clause and the result for each contract." },
      { title: "Request the consents", text: "Prioritize the agreements that are most important to the business." },
    ],
    pointsTitle: "Identify required consents early",
    points: [
      { clip: "consent", title: "Clear classification", text: "Each contract is marked as requiring consent, not requiring consent or unclear. Unclear provisions are referred to a lawyer." },
      { clip: "closing", title: "Consent tracking", text: "Add each consent to the closing checklist and record when it is requested and received." },
      { clip: "verify", title: "Team review", text: "For larger data rooms, use a review table to assign contracts and record verification." },
    ],
    second: { title: "The consent table", text: "The first step locates the relevant clauses. The second separates contracts that require consent from those that need further review.", demo: <WorkflowDemo job={CONSENTS} />, moves: runMoves("Required consents", "Unclear provisions") },
    faq: [
      { q: "What constitutes a change of control?", a: "The definition depends on the contract. It may include a sale of a majority of shares, a merger or a change of board. The table records the trigger for each clause." },
      { q: "What if a contract has no such clause?", a: "The table records “None found”. We recommend a manual check of the most significant contracts." },
      { q: "Does an assignment clause apply to a stock sale?", a: "In many cases it does not, although some clauses are drafted to include one, and courts differ on mergers. A lawyer should confirm the position." },
      LIMITS,
    ],
    related: ["document-review-matrix", "work-product-drafting", "matter-intelligence"],
  },

  "diligence-issues-lists": {
    title: "AI due diligence and issues lists · Whitlock",
    description: "Whitlock reviews a data room, ranks issues by risk with page references, and identifies documents that appear to be missing.",
    h1: "Due diligence issues lists",
    lede: "Set out the client’s priorities. Whitlock reviews the data room, ranks the issues by risk and identifies documents that appear to be missing.",
    demo: <ReadDemo doc={READ["diligence-issues-lists"]} />,
    moves: readMoves("Review the guaranty", "View the suggested action", "Review the unsigned contract"),
    outcome: "list",
    how: [
      { title: "Add the data room", text: "Upload a folder or zip archive to a Vault for the transaction." },
      { title: "Set the priorities", text: "Describe the matters of greatest concern to the client." },
      { title: "Review the issues", text: "Begin with the high-risk items and confirm each against its source." },
    ],
    pointsTitle: "A focused diligence process",
    points: [
      { clip: "risk", title: "Issues ranked by risk", text: "Each issue includes a risk level, a source reference and a suggested action." },
      { clip: "consent", title: "Consent analysis", text: "Run the change-of-control check on the same Vault for a full table of required consents." },
      { clip: "wall", title: "Restricted access", text: "Limit the data room to the deal team. An ethical wall excludes anyone with a conflict, including administrators." },
    ],
    second: { title: "Data room review", text: "Whitlock reviews each document, consolidates the findings and lists documents that are referred to but not included.", demo: <WorkflowDemo job={DILIGENCE} />, moves: runMoves("High-risk issues", "Medium-risk issues", "Missing documents") },
    faq: [
      { q: "How is risk assessed?", a: "Whitlock applies its own assessment together with the priorities you provide. Treat the ratings as guidance and revise them as required." },
      { q: "Can several people work on the review?", a: "Yes. Review tables allow you to assign files, add comments and mark each document as verified or flagged." },
      { q: "Can the list be exported?", a: "Yes. The completed list can be downloaded as a Word document." },
      LIMITS,
    ],
    related: ["document-review-matrix", "matter-intelligence", "practice-workflows"],
  },

  "deposition-digests": {
    title: "AI deposition summaries with page and line · Whitlock",
    description: "Whitlock summarizes deposition transcripts by topic, with page and line references, key admissions and recommended follow-up questions.",
    h1: "Deposition summaries",
    lede: "Whitlock organizes testimony by topic, preserves key admissions in the witness’s own words and provides page and line references.",
    demo: <ReadDemo doc={READ["deposition-digests"]} />,
    moves: readMoves("Review the speed admission", "View the follow-up", "Review an unclear answer"),
    outcome: "answer",
    how: [
      { title: "Add the transcript", text: "Use a version that includes page and line numbers." },
      { title: "Review the summary", text: "Read the testimony by topic, followed by admissions and unclear answers." },
      { title: "Plan the follow-up", text: "Use the recommended questions for further discovery or the next witness." },
    ],
    pointsTitle: "Prepare for the next stage of the case",
    points: [
      { clip: "depo", title: "Referenced admissions", text: "Each admission includes its page and line for use in motions and at trial." },
      { clip: "conflict", title: "Comparison with the record", text: "Combine the transcript with other documents to identify conflicting accounts." },
      { clip: "draft", title: "Motion drafting", text: "Prepare a draft that relies on the testimony and format it for court. Verify each quotation before filing." },
    ],
    second: { title: "The deposition workflow", text: "The workflow summarizes the testimony by topic and then lists admissions and recommended follow-up.", demo: <WorkflowDemo />, moves: runMoves("Review admissions", "Review follow-ups") },
    faq: [
      { q: "Can Whitlock process a full-day transcript?", a: "In most cases, yes. If a transcript exceeds the limit for a single run, it can be divided by volume." },
      { q: "Are condensed transcripts supported?", a: "A full-size transcript is recommended, because several pages on one sheet can affect the page references." },
      { q: "Will every inconsistency be identified?", a: "No. Whitlock assists with identifying changes in testimony. Assessing the witness remains a matter for the lawyer." },
      { q: "Can the topics be customized?", a: "Yes. Edit the first step to list the topics you require, then save the version." },
    ],
    related: ["matter-intelligence", "work-product-drafting", "practice-workflows"],
  },

  "case-chronologies": {
    title: "AI case chronologies for litigation · Whitlock",
    description: "Whitlock extracts dated events from every document in a case, orders them with their sources, and lists where the documents conflict.",
    h1: "Case chronologies",
    lede: "Whitlock extracts dated events from every document, records the source of each and identifies where the documents conflict.",
    demo: <ReadDemo doc={READ["case-chronologies"]} />,
    moves: readMoves("Review the second event", "View the people involved", "Review the crash"),
    outcome: "timeline",
    how: [
      { title: "Add the documents", text: "Place emails, logs, reports and testimony in one Vault." },
      { title: "Resolve the conflicts", text: "Review the events that the documents record differently." },
      { title: "Refine the chronology", text: "Edit the result and run the workflow again as documents are added." },
    ],
    pointsTitle: "A shared view of the facts",
    points: [
      { clip: "timeline", title: "Events from every document", text: "Emails, logs, reports and testimony are combined in one sequence." },
      { clip: "conflict", title: "Conflicts identified", text: "Differing dates and descriptions are listed separately for further investigation." },
      { clip: "wall", title: "Controlled access", text: "The chronology remains within the matter, and you decide who can open it." },
    ],
    second: { title: "The chronology workflow", text: "Whitlock lists the events in each document and combines entries that describe the same event.", demo: <WorkflowDemo job={CHRONOLOGY} />, moves: runMoves("Review the chronology", "Review conflicts") },
    faq: [
      { q: "When should we use the Facts page instead?", a: "The workflow produces a single document. The Facts page suits longer cases, because people, dates and events can be updated and searched over time." },
      { q: "How are approximate dates treated?", a: "Whitlock retains the date as stated in the document. The position of an approximate date should be confirmed." },
      { q: "Can the chronology be shared externally?", a: "Yes. It can be downloaded as a Word document. Review it for work product before sharing." },
      LIMITS,
    ],
    related: ["matter-intelligence", "work-product-drafting", "medical-chronologies"],
  },

  "discovery-responses": {
    title: "AI discovery responses and objections · Whitlock",
    description: "Whitlock lists each discovery request, suggests objections with reasons, and drafts responses from the client’s facts for a lawyer to review.",
    h1: "Discovery responses and objections",
    lede: "Whitlock drafts a response to each request from the facts you provide, suggests applicable objections and identifies items for the client to confirm.",
    demo: <ReadDemo doc={READ["discovery-responses"]} />,
    moves: readMoves("Review Request 5", "View the draft response", "Review Request 7"),
    outcome: "letter",
    how: [
      { title: "Add the requests", text: "Provide the requests and a summary of the client’s position." },
      { title: "Review each response", text: "Edit the drafts and remove objections that do not apply." },
      { title: "Confirm with the client", text: "Send the items marked [CONFIRM] to the client for a response." },
    ],
    pointsTitle: "A structured approach to written discovery",
    points: [
      { clip: "objection", title: "Reasoned objections", text: "Each suggested objection includes the reason it may apply to the request." },
      { clip: "draft", title: "Court formatting", text: "Convert the completed responses to a court-formatted Word document, with the date and signature left blank." },
      { clip: "wall", title: "Protected files", text: "Keep privileged documents in a Vault that only the case team can open." },
    ],
    second: { title: "The discovery workflow", text: "The first step lists every request. The second prepares the responses and objections.", demo: <WorkflowDemo job={DISCOVERY} />, moves: runMoves("Review Request 4", "Review Request 7") },
    faq: [
      { q: "Which types of request are supported?", a: "Interrogatories, requests for production and requests for admission. Responses to requests for admission require particular care." },
      { q: "Does Whitlock calculate the response deadline?", a: "This workflow does not. The deadline should be determined and entered by a lawyer under the applicable rules." },
      { q: "Does the workflow search our documents?", a: "It uses the facts you provide. To search the case file, ask a question in the matter’s Vault and add the findings to the facts." },
      { q: "Who signs and serves the responses?", a: "The lawyer or the client, as the rules require. Whitlock does not sign, serve or file documents." },
    ],
    related: ["work-product-drafting", "matter-intelligence", "practice-workflows"],
  },

  "lease-abstracts": {
    title: "AI lease abstraction for commercial leases · Whitlock",
    description: "Whitlock summarizes commercial leases, covering rent, options, repairs and unusual clauses, with a section reference for each term.",
    h1: "Lease abstracts",
    lede: "Whitlock summarizes the principal terms of a commercial lease on one page, with a section reference for each.",
    demo: <ReadDemo doc={READ["lease-abstracts"]} />,
    moves: readMoves("Review the unusual clause", "View the client question", "Review the rent"),
    outcome: "table",
    how: [
      { title: "Add the lease", text: "Include all amendments so that the abstract reflects current terms." },
      { title: "Review the abstract", text: "Confirm the financial terms and dates against the cited sections." },
      { title: "Share the result", text: "Download the abstract for Word and store it with the lease." },
    ],
    pointsTitle: "From single leases to full portfolios",
    points: [
      { clip: "abstract", title: "Complete summaries", text: "Terms that do not appear in the lease are recorded as “Not stated”." },
      { clip: "reminder", title: "Date reminders", text: "The matter team is reminded 90, 30 and 7 days before key dates in tracked leases." },
      { clip: "table", title: "Portfolio review", text: "Apply the same questions to every lease and export the results to Excel." },
    ],
    second: { title: "The lease abstract workflow", text: "The abstract covers financial terms, key dates and unusual clauses in a single step.", demo: <WorkflowDemo job={LEASE} />, moves: runMoves("Financial terms", "Key dates", "Unusual clauses") },
    faq: [
      { q: "Can Whitlock abstract a large portfolio?", a: "Yes. Review tables read each lease separately, with up to 20 questions and a quote and page for every answer." },
      { q: "Can we use our own abstract format?", a: "Yes. Edit the step to list your terms in the required order, then save it for the firm." },
      { q: "Are renewal deadlines calculated?", a: "The Lease renewal deadlines workflow calculates each notice date and marks unclear terms [VERIFY]. Confirm each date before relying on it." },
      SCANS,
    ],
    related: ["document-review-matrix", "practice-workflows", "matter-intelligence"],
  },

  "employment-agreement-review": {
    title: "AI employment agreement review by state · Whitlock",
    description: "Whitlock summarizes employment agreements, flags terms that may not be enforceable where the employee works, and suggests revisions.",
    h1: "Employment agreement review",
    lede: "Whitlock summarizes the key terms, identifies provisions that may not be enforceable where the employee works and marks points of law for verification.",
    demo: <ReadDemo doc={READ["employment-agreement-review"]} />,
    moves: readMoves("Review the ideas clause", "View suggested wording", "Review the arbitration clause"),
    outcome: "redline",
    how: [
      { title: "Add the agreement", text: "Include any side letters that affect its terms." },
      { title: "Specify the location", text: "Enter the state or country in which the employee works." },
      { title: "Verify the findings", text: "Confirm each point marked [VERIFY] against current law." },
    ],
    pointsTitle: "Consistent review across jurisdictions",
    points: [
      { clip: "flags", title: "Review by jurisdiction", text: "Specify where the employee works, and the terms are assessed with that location in mind." },
      { clip: "redline", title: "Suggested revisions", text: "Each flagged term includes suggested wording, which can be applied in Word as tracked changes." },
      { clip: "wall", title: "Confidential information", text: "Limit access to compensation details and related documents to selected colleagues." },
    ],
    second: { title: "The employment agreement workflow", text: "The workflow summarizes the key terms and then lists flagged provisions with suggested revisions.", demo: <WorkflowDemo job={AGREEMENT} />, moves: runMoves("Review flagged terms", "Review key terms") },
    faq: [
      { q: "Is the legal information current?", a: "It may not be. Employment law changes frequently, so points of law are marked for verification by a lawyer." },
      { q: "Can it be used for contractor agreements?", a: "Yes. Edit the first step to cover matters such as control of the work, which affects classification." },
      { q: "Can several agreements be reviewed together?", a: "Yes. A review table compares terms such as non-competes, notice and bonuses across a set of agreements." },
      { q: "Are agreements outside the United States supported?", a: "You can specify a country instead of a state. A lawyer qualified in that jurisdiction should review the results." },
    ],
    related: ["redlining-and-matter-email", "document-review-matrix", "practice-workflows"],
  },

  "severance-review": {
    title: "AI severance agreement review · Whitlock",
    description: "Whitlock summarizes a severance offer, identifies concerns for the employee and drafts an email to the employer requesting changes.",
    h1: "Severance agreement review",
    lede: "Whitlock summarizes the offer, identifies the principal concerns for the employee and drafts a reply requesting changes.",
    demo: <ReadDemo doc={READ["severance-review"]} />,
    moves: readMoves("Review the signing period", "View the draft reply", "Review the one-sided term"),
    outcome: "letter",
    how: [
      { title: "Add the agreement", text: "Include any earlier agreement to which it refers." },
      { title: "Review the concerns", text: "Assess the payment, release, deadlines and restrictions." },
      { title: "Finalize the reply", text: "Edit the draft with your client’s priorities and send it yourself." },
    ],
    pointsTitle: "Timely advice on severance offers",
    points: [
      { clip: "reply", title: "Draft reply", text: "The email covers the three to five most significant points in fewer than 300 words." },
      { clip: "build", title: "Employer version", text: "Edit the steps to review an agreement on behalf of the employer, then save the version." },
      { clip: "wall", title: "Confidential matters", text: "Access is limited to the people you select." },
    ],
    second: { title: "The severance workflow", text: "The first step summarizes the payment, release and deadlines. The second drafts the reply.", demo: <WorkflowDemo job={SEVERANCE} />, moves: runMoves("Review the concerns", "Read the reply") },
    faq: [
      { q: "Does the review cover consideration periods?", a: "It reports the periods stated in the agreement. Federal and state law may set minimum periods, which a lawyer should confirm." },
      { q: "Does Whitlock assess whether an offer is fair?", a: "No. It identifies missing and one-sided terms. The overall assessment remains with the lawyer." },
      { q: "Can it assess potential claims?", a: "This workflow reviews only the agreement. Related documents can be added to a Vault and searched separately." },
      { q: "How is client information protected?", a: "You control access to the matter, and your content is not used to train AI models." },
    ],
    related: ["practice-workflows", "redlining-and-matter-email", "matter-intelligence"],
  },
};

export const CASE_EXTRAS: Record<UseSlug, Extra> = {
  "nda-review": {
    shows: [],
    people: [
      { role: "In-house counsel", text: "Apply the same standard of review to every incoming NDA.", photo: "typing" },
      { role: "Associates", text: "Present the principal issues with suggested wording.", photo: "smiling" },
      { role: "Contract managers", text: "Identify which agreements require legal review.", photo: "plants" },
    ],
  },
  "purchase-agreement-review": {
    shows: [],
    people: [
      { role: "Partners", text: "Review the cap, basket and escrow before a client call.", photo: "steps" },
      { role: "Associates", text: "Build an issues list from a ranked initial review.", photo: "desk" },
      { role: "Smaller firms", text: "Review substantial agreements with a smaller team.", photo: "paralegal" },
    ],
  },
  "change-of-control-review": {
    shows: [],
    people: [
      { role: "Buyer’s counsel", text: "Identify contracts at risk before signing.", photo: "street" },
      { role: "Seller’s counsel", text: "Anticipate the buyer’s questions and begin consent requests.", photo: "thinking" },
      { role: "Paralegals", text: "Maintain one record of consents requested and received.", photo: "administrator" },
    ],
  },
  "diligence-issues-lists": {
    shows: [],
    people: [
      { role: "Associates", text: "Concentrate on the contracts that carry the greatest risk.", photo: "red" },
      { role: "Deal leads", text: "Review principal risks while terms remain open to negotiation.", photo: "formal" },
      { role: "Paralegals", text: "Prepare the request list for missing documents.", photo: "lookout" },
    ],
  },
  "deposition-digests": {
    shows: [],
    people: [
      { role: "Trial lawyers", text: "Locate testimony by topic, page and line.", photo: "listening" },
      { role: "Associates", text: "Prepare a clear summary for the supervising partner.", photo: "drafting" },
      { role: "Paralegals", text: "Organize testimony and add notes on exhibits.", photo: "administrator" },
    ],
  },
  "case-chronologies": {
    shows: [],
    people: [
      { role: "Lawyers joining a case", text: "Understand the sequence of events before reviewing the file.", photo: "street" },
      { role: "Paralegals", text: "Focus on verifying dates instead of compiling them.", photo: "phone" },
      { role: "Trial teams", text: "Work from one agreed account of the facts.", photo: "citing" },
    ],
  },
  "discovery-responses": {
    shows: [],
    people: [
      { role: "Associates", text: "Begin with a draft response to every request.", photo: "typing" },
      { role: "Partners", text: "Review objections together with the reasoning for each.", photo: "steps" },
      { role: "Clients", text: "Respond to one consolidated list of questions.", photo: "home" },
    ],
  },
  "lease-abstracts": {
    shows: [],
    people: [
      { role: "Real estate lawyers", text: "Respond promptly to questions about lease terms.", photo: "calling" },
      { role: "Paralegals", text: "Prepare abstracts in a consistent format.", photo: "desk" },
      { role: "Asset managers", text: "Refer to the relevant section when seeking advice.", photo: "stone" },
    ],
  },
  "employment-agreement-review": {
    shows: [],
    people: [
      { role: "Employee counsel", text: "Explain the terms of an agreement to a client clearly.", photo: "smiling" },
      { role: "Employer counsel", text: "Identify standard terms that do not suit the jurisdiction.", photo: "steps" },
      { role: "HR teams", text: "Determine which agreements require legal review.", photo: "answering" },
    ],
  },
  "severance-review": {
    shows: [],
    people: [
      { role: "Employment lawyers", text: "Provide a clear assessment at the first meeting.", photo: "lookout" },
      { role: "Solo practitioners", text: "Respond to short deadlines with a structured review.", photo: "portrait" },
      { role: "Legal clinics", text: "Assist more clients with the agreements they receive.", photo: "listening" },
    ],
  },
};

/** The page that leads to all of them. */
export const CASES_OVERVIEW: PlatformContent = {
  title: "AI use cases for law firms · Whitlock",
  description: "See how law firms use Whitlock for NDA review, due diligence, deposition summaries, discovery responses, lease abstracts and employment matters.",
  h1: "Use cases for legal teams",
  lede: "Explore how Whitlock supports common legal tasks, from contract review to litigation. Each example includes an interactive demonstration.",
  demo: (
    <AreaDemo
      label="Kind of document"
      jobs={[
        { area: "NDA", job: NDA },
        { area: "Data room", job: DILIGENCE },
        { area: "Transcript" },
        { area: "Discovery requests", job: DISCOVERY },
        { area: "Lease", job: LEASE },
        { area: "Severance offer", job: SEVERANCE },
      ]}
    />
  ),
  moves: [
    { say: "Select a document", click: ".q-pick button:nth-of-type(3)", hold: 1200 },
    { say: "Run the workflow", click: ".f-run", hold: 900 },
    { say: "Review follow-ups", click: ".f-tabs button:nth-of-type(2)", after: ".f-out[data-on]", hold: 2800 },
    { say: "Select a lease", click: ".q-pick button:nth-of-type(5)", hold: 1200 },
    { say: "Review the abstract", click: ".f-run", hold: 4200 },
  ],
  outcome: "table",
  how: [
    { title: "Add the documents", text: "Place the documents for the matter in one Vault." },
    { title: "Run the workflow", text: "Whitlock reads each document and applies the steps for the task." },
    { title: "Review the work product", text: "Check the findings, make your edits and download the result." },
  ],
  pointsTitle: "A consistent process for every task",
  points: [
    { clip: "check", title: "Referenced results", text: "Findings cite the section, page or line. Uncertain points are marked [VERIFY] or [CONFIRM]." },
    { clip: "build", title: "Adaptable steps", text: "Edit the plain-English instructions to reflect your firm’s process, then save the version." },
    { clip: "draft", title: "Finished documents", text: "Download results as a Word document or apply court formatting." },
  ],
  faq: [
    { q: "What if our task is not listed?", a: "Whitlock includes further ready-made workflows. You can also describe a task, and Whitlock will propose the steps for your review." },
    { q: "Are workflows an additional cost?", a: "No. They are included in every plan. Plans differ in AI usage and storage." },
    { q: "Can results be sent directly to a client?", a: "Results are first drafts. A lawyer should review them against the source documents before they are shared." },
    LIMITS,
  ],
  related: ["practice-workflows", "document-review-matrix", "matter-intelligence"],
};

export const CASES_EXTRA: Extra = {
  shows: [],
  people: [
    { role: "Solo practitioners", text: "Obtain a structured initial review without additional staff.", photo: "home" },
    { role: "Associates", text: "Begin with a draft and focus on legal analysis.", photo: "portrait" },
    { role: "Paralegals", text: "Produce initial reviews in a consistent format.", photo: "smiling" },
  ],
};
