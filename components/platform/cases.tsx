import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";
import type { Move } from "@/components/home/demos/Guide";
import type { UseSlug } from "@/lib/use-cases";
import { AGREEMENT, CHRONOLOGY, CONSENTS, runMoves, SEVERANCE } from "./areas";
import { PRIVATE, type Brief } from "./brief";
import { AreaDemo } from "./demos/AreaDemo";
import { ReadDemo, type Reading } from "./demos/ReadDemo";

const NDA: Job = {
  file: "NDA: Orbit and Calder",
  steps: ["Key terms", "Risks and suggested edits"],
  result: [
    { name: "Risks", rows: [["High: confidentiality obligations are perpetual", "§ 5"], ["High: oral information is covered without written confirmation", "§ 1"], ["Medium: two-year restriction on hiring employees", "§ 7"]] },
    { name: "Key terms", rows: [["Mutual, signed March 3, 2026", "p. 1"], ["Delaware law applies", "§ 11"], ["Residual knowledge: Not stated", ""]] },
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

export const CASE_CONTENT: Record<UseSlug, Brief> = {
  "nda-review": {
    title: "AI NDA review for law firms and legal teams · Whitlock",
    description: "Whitlock reads an NDA, explains the risks and suggests better wording that you can apply in Word.",
    h1: "NDA review",
    lede: "Whitlock reads the NDA, explains the risks and suggests better wording.",
    demo: <ReadDemo doc={READ["nda-review"]} />,
    moves: readMoves("Review the duration", "View suggested wording", "Review the hiring clause"),
    does: [
      { clip: "redline", title: "Fix the risky terms", text: "Each risk is explained, with suggested wording you can apply in Word." },
      { clip: "verify", title: "Compare many NDAs", text: "See how the terms differ across all your NDAs in one table." },
      { clip: "build", title: "Use your own standards", text: "Save your firm’s review steps and use them for each new NDA." },
    ],
    outcome: "redline",
    how: [
      { title: "Add the NDA", text: "Upload the file or paste the text." },
      { title: "Review the risks", text: "The most serious ones are listed first." },
      { title: "Accept the edits", text: "Keep the wording you agree with and return the draft." },
    ],
    faq: [
      { q: "Can Whitlock use our own NDA standards?", a: "Yes. In Word, it can review an NDA against your firm’s playbook." },
      { q: "Does it work for one-way and mutual NDAs?", a: "Yes. Both are supported." },
      PRIVATE,
    ],
    photo: "typing",
  },

  "purchase-agreement-review": {
    title: "AI purchase agreement review for buyers · Whitlock",
    description: "Whitlock summarizes a purchase agreement and lists the main issues for the buyer, with suggested changes.",
    h1: "Purchase agreement review",
    lede: "Whitlock summarizes the deal and lists the main issues for the buyer, with suggested changes.",
    demo: <ReadDemo doc={READ["purchase-agreement-review"]} />,
    moves: readMoves("Review the deductible", "View the suggested change", "Review the recovery limit"),
    does: [
      { clip: "terms", title: "See the deal in one table", text: "Price, escrow and closing conditions, each with its section." },
      { clip: "redline", title: "Negotiate with ready edits", text: "Apply suggested changes in Word, with the reason beside each one." },
      { clip: "closing", title: "Track what is left to close", text: "Keep consents, certificates and payments on one checklist." },
    ],
    outcome: "list",
    how: [
      { title: "Add the agreement", text: "Upload the latest draft." },
      { title: "Review the issues", text: "The most important ones are listed first." },
      { title: "Prepare your response", text: "Edit the suggested changes for your client." },
    ],
    faq: [
      { q: "Can Whitlock review for the seller?", a: "Yes. Change the instructions to name the seller and save that version." },
      { q: "Does it work for stock and asset purchases?", a: "Yes. Both are supported." },
      { q: "Does it replace a lawyer’s review?", a: "No. It gives the lawyer a first review to check against the agreement." },
    ],
    photo: "formal",
  },

  "change-of-control-review": {
    title: "AI change-of-control review for M&A · Whitlock",
    description: "Whitlock reads the contracts in a deal and shows which ones need consent before closing.",
    h1: "Change-of-control review",
    lede: "Whitlock reads the contracts in a deal and shows which ones need consent before closing.",
    demo: <ReadDemo doc={READ["change-of-control-review"]} />,
    moves: readMoves("Review the unclear clause", "View the recommendation", "Review the lease"),
    does: [
      { clip: "consent", title: "Find who must consent", text: "Each contract is marked as consent needed, not needed or unclear." },
      { clip: "closing", title: "Track each consent", text: "Record when each consent is requested and received." },
      { clip: "verify", title: "Share the review", text: "Assign contracts to your team and see what has been checked." },
    ],
    outcome: "table",
    how: [
      { title: "Add the contracts", text: "Upload them with their amendments." },
      { title: "Review the results", text: "Read the clause behind each result." },
      { title: "Request the consents", text: "Start with the most important contracts." },
    ],
    faq: [
      { q: "What is a change of control?", a: "It is usually a sale of most of a company’s shares, a merger or a change of board. Each contract sets its own definition." },
      { q: "Will Whitlock find every clause?", a: "No automated review is complete. Read the key contracts in full before you rely on the result." },
      PRIVATE,
    ],
    photo: "street",
  },

  "diligence-issues-lists": {
    title: "AI due diligence review for law firms · Whitlock",
    description: "Whitlock reads a data room, ranks the issues by risk and lists the documents that appear to be missing.",
    h1: "Due diligence",
    lede: "Whitlock reads the data room, ranks the issues by risk and lists what appears to be missing.",
    demo: <ReadDemo doc={READ["diligence-issues-lists"]} />,
    moves: readMoves("Review the guaranty", "View the suggested action", "Review the unsigned contract"),
    does: [
      { clip: "risk", title: "Rank the issues by risk", text: "See the most serious issues first, each with a suggested action." },
      { clip: "consent", title: "Find required consents", text: "See which contracts need consent before the deal can close." },
      { clip: "wall", title: "Limit access to the deal team", text: "Choose who can open the data room and block anyone with a conflict." },
    ],
    outcome: "list",
    how: [
      { title: "Add the data room", text: "Upload a folder or a zip file." },
      { title: "Set the priorities", text: "Describe what matters most to the client." },
      { title: "Review the issues", text: "Start with the high-risk items." },
    ],
    faq: [
      { q: "How does Whitlock rank risk?", a: "It uses its own assessment and the priorities you describe. A lawyer should confirm each rating." },
      { q: "Can several people work on the review?", a: "Yes. You can assign documents, add comments and mark each one as checked." },
      { q: "Can we export the list?", a: "Yes. You can download it as a Word document." },
    ],
    photo: "focus",
  },

  "deposition-digests": {
    title: "AI deposition summaries with page and line · Whitlock",
    description: "Whitlock summarizes a deposition by topic and lists the key admissions, with page and line references.",
    h1: "Deposition summaries",
    lede: "Whitlock summarizes the testimony by topic and lists the key admissions, with page and line.",
    demo: <ReadDemo doc={READ["deposition-digests"]} />,
    moves: readMoves("Review the speed admission", "View the follow-up", "Review an unclear answer"),
    does: [
      { clip: "depo", title: "Find the key admissions", text: "Read each one in the witness’s own words, with its page and line." },
      { clip: "conflict", title: "Find conflicting accounts", text: "Compare the testimony with the other documents in the case." },
      { clip: "draft", title: "Use it in a motion", text: "Turn the testimony into a draft in court format." },
    ],
    outcome: "answer",
    how: [
      { title: "Add the transcript", text: "Upload a version with page and line numbers." },
      { title: "Read the summary", text: "See the testimony by topic, then the admissions." },
      { title: "Plan the follow-up", text: "Use the suggested questions for the next step." },
    ],
    faq: [
      { q: "Can Whitlock read a full-day transcript?", a: "In most cases, yes. A very long transcript can be split by volume." },
      { q: "Will it find every inconsistency?", a: "No. It points out many of them, but the lawyer still assesses the witness." },
      PRIVATE,
    ],
    photo: "listening",
  },

  "case-chronologies": {
    title: "AI case chronologies for litigation · Whitlock",
    description: "Whitlock puts the events from all your case documents in one timeline and shows where the documents disagree.",
    h1: "Case chronologies",
    lede: "Whitlock puts the events from your case documents in one timeline and shows where they disagree.",
    demo: <ReadDemo doc={READ["case-chronologies"]} />,
    moves: readMoves("Review the second event", "View the people involved", "Review the crash"),
    does: [
      { clip: "timeline", title: "See events in order", text: "Emails, reports and testimony are combined in one timeline." },
      { clip: "conflict", title: "See where documents disagree", text: "Conflicting dates and accounts are listed for you to resolve." },
      { clip: "wall", title: "Keep it within the case team", text: "Choose who can open the chronology and the files behind it." },
    ],
    outcome: "timeline",
    how: [
      { title: "Add the documents", text: "Upload emails, reports and testimony." },
      { title: "Review the timeline", text: "Open the source behind each event." },
      { title: "Resolve the conflicts", text: "Decide which account is correct." },
    ],
    faq: [
      { q: "Can we update the chronology?", a: "Yes. Edit it yourself, or run it again when you add documents." },
      { q: "Can we share it outside the firm?", a: "Yes. Download it as a Word document, and check it for privileged content first." },
      PRIVATE,
    ],
    photo: "phone",
  },

  "discovery-responses": {
    title: "AI discovery responses and objections · Whitlock",
    description: "Whitlock drafts a response to each discovery request, suggests objections and marks what the client must confirm.",
    h1: "Discovery responses",
    lede: "Whitlock drafts a response to each request, suggests objections and marks what the client must confirm.",
    demo: <ReadDemo doc={READ["discovery-responses"]} />,
    moves: readMoves("Review Request 5", "View the draft response", "Review Request 7"),
    does: [
      { clip: "objection", title: "Draft every response", text: "Each request gets a draft, with suggested objections and the reasons for them." },
      { clip: "draft", title: "Format it for court", text: "Get a Word document in court format. You add the date and signature." },
      { clip: "wall", title: "Protect privileged files", text: "Only the people you choose can open them." },
    ],
    outcome: "letter",
    how: [
      { title: "Add the requests", text: "Include a summary of your client’s position." },
      { title: "Review each response", text: "Edit the drafts and remove what does not apply." },
      { title: "Confirm with the client", text: "Send the client one list of open questions." },
    ],
    faq: [
      { q: "Which requests does it support?", a: "Interrogatories, requests for production and requests for admission." },
      { q: "Does Whitlock work out the deadline?", a: "No. A lawyer should confirm the deadline under the court’s rules." },
      { q: "Does Whitlock file or serve the responses?", a: "No. The lawyer or the client signs and serves them." },
    ],
    photo: "steps",
  },

  "lease-abstracts": {
    title: "AI lease abstraction for commercial leases · Whitlock",
    description: "Whitlock summarizes a commercial lease on one page, including rent, key dates, repairs and unusual clauses.",
    h1: "Lease abstracts",
    lede: "Whitlock summarizes a commercial lease on one page, including rent, key dates and unusual clauses.",
    demo: <ReadDemo doc={READ["lease-abstracts"]} />,
    moves: readMoves("Review the unusual clause", "View the client question", "Review the rent"),
    does: [
      { clip: "abstract", title: "See the key terms", text: "Rent, options and repairs, each with its section in the lease." },
      { clip: "reminder", title: "Get date reminders", text: "Your team is reminded before renewal and notice dates." },
      { clip: "table", title: "Compare every lease", text: "Ask the same questions of a whole portfolio in one table." },
    ],
    outcome: "table",
    how: [
      { title: "Add the lease", text: "Include any amendments." },
      { title: "Review the summary", text: "Check the rent and dates against the lease." },
      { title: "Share the result", text: "Download it as a Word document." },
    ],
    faq: [
      { q: "Can Whitlock summarize a large portfolio?", a: "Yes. A review table reads each lease separately and puts the answers side by side." },
      { q: "Can we use our own format?", a: "Yes. Choose the terms you want, then save the format for your firm." },
      PRIVATE,
    ],
    photo: "calling",
  },

  "employment-agreement-review": {
    title: "AI employment agreement review by state · Whitlock",
    description: "Whitlock reviews an employment agreement, marks terms that may not be enforceable in the state and suggests changes.",
    h1: "Employment agreement review",
    lede: "Whitlock marks the terms that may not be enforceable where the employee works and suggests changes.",
    demo: <ReadDemo doc={READ["employment-agreement-review"]} />,
    moves: readMoves("Review the ideas clause", "View suggested wording", "Review the arbitration clause"),
    does: [
      { clip: "flags", title: "Check the terms by state", text: "Tell Whitlock where the employee works, and it marks terms of concern." },
      { clip: "redline", title: "Suggest better wording", text: "Apply the changes you accept in Word as tracked changes." },
      { clip: "wall", title: "Keep pay details private", text: "Choose who can open the agreement." },
    ],
    outcome: "redline",
    how: [
      { title: "Add the agreement", text: "Upload it with any side letters." },
      { title: "Enter the location", text: "Name the state or country where the employee works." },
      { title: "Review the terms", text: "Confirm each marked term against current law." },
    ],
    faq: [
      { q: "Is the legal information current?", a: "It may not be. Employment law changes often, so points of law are marked for a lawyer to confirm." },
      { q: "Can several agreements be compared?", a: "Yes. A review table shows how their terms differ." },
      PRIVATE,
    ],
    photo: "smiling",
  },

  "severance-review": {
    title: "AI severance agreement review · Whitlock",
    description: "Whitlock reviews a severance offer, lists the main concerns for the employee and drafts a reply to the employer.",
    h1: "Severance agreement review",
    lede: "Whitlock reviews the offer, lists the main concerns for the employee and drafts the reply.",
    demo: <ReadDemo doc={READ["severance-review"]} />,
    moves: readMoves("Review the signing period", "View the draft reply", "Review the one-sided term"),
    does: [
      { clip: "reply", title: "Draft the reply", text: "Start from a short email that asks for the most important changes." },
      { clip: "build", title: "Review for either side", text: "Change the steps to represent the employer and save that version." },
      { clip: "wall", title: "Keep the matter private", text: "Choose who can open the file." },
    ],
    outcome: "letter",
    how: [
      { title: "Add the agreement", text: "Upload the offer from the employer." },
      { title: "Review the concerns", text: "See the payment, release and deadlines." },
      { title: "Send the reply", text: "Edit the draft and send it yourself." },
    ],
    faq: [
      { q: "Does Whitlock decide whether an offer is fair?", a: "No. It points out missing and one-sided terms. The lawyer makes the assessment." },
      { q: "Does Whitlock send the reply?", a: "No. You edit the draft and send it yourself." },
      PRIVATE,
    ],
    photo: "lookout",
  },
};

/** The page that leads to all of them. */
export const CASES_OVERVIEW: Brief = {
  title: "AI use cases for law firms · Whitlock",
  description: "See how Whitlock handles NDA review, due diligence, deposition summaries, discovery responses, leases and more.",
  h1: "Use cases for legal teams",
  lede: "Choose a task to see how Whitlock helps with it.",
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
    { title: "Add your documents", text: "Upload the files for the matter." },
    { title: "Choose a task", text: "Pick one of the ready-made workflows." },
    { title: "Review the result", text: "Edit it and download the finished document." },
  ],
  faq: [
    { q: "What if our task is not listed?", a: "Describe the task in plain English, and Whitlock suggests the steps for you to review and save." },
    { q: "Do workflows cost extra?", a: "No. They are included in every plan." },
    { q: "Can we send results straight to a client?", a: "No. Each result is a first draft that a lawyer should check first." },
  ],
  photo: "portrait",
};
