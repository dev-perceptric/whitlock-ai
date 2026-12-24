import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";
import type { Move } from "@/components/home/demos/Guide";
import { GALLERY } from "@/components/home/gallery";
import type { UseSlug } from "@/lib/use-cases";
import { AGREEMENT, CHRONOLOGY, CONSENTS, LIMITS, runMoves, SEVERANCE } from "./areas";
import { AreaDemo } from "./demos/AreaDemo";
import { ReadDemo, type Reading } from "./demos/ReadDemo";
import type { Extra } from "./extras";
import { SCANS, type PlatformContent } from "./pages";

/** Results name the section or page, and people open the file to read it. The demo saves them that trip. */
export const CASE_NOTE = "Everything here is made up. Your own result names the section or page for each point. We’ve put the document beside it so you can see how the two fit together.";

const NDA: Job = {
  file: "NDA: Orbit and Calder",
  steps: ["Key terms", "Risks and suggested edits"],
  result: [
    { name: "Risks", rows: [["High: the duty to keep secrets never ends", "§ 5"], ["High: oral information counts with no written follow-up", "§ 1"], ["Medium: no staff can be hired for two years", "§ 7"]] },
    { name: "Key terms", rows: [["Mutual, signed March 3, 2026", "p. 1"], ["Delaware law applies", "§ 11"], ["Residual knowledge: Not stated", ""]] },
  ],
};

const PURCHASE: Job = {
  file: "Asset purchase agreement: Orbit",
  steps: ["Deal summary", "Buyer issues list"],
  result: [
    { name: "Buyer issues", rows: [["The seller’s promises end six months after closing", "§ 9.1"], ["Claims under $150,000 can’t be made at all", "§ 9.4"], ["No repayment if a key customer leaves", "§ 2.6"]] },
    { name: "Deal summary", rows: [["Price: $4,200,000, paid in cash at closing", "§ 2.1"], ["Escrow: $420,000 for 18 months", "§ 2.3"], ["Non-compete: Not stated", ""]] },
  ],
};

const DILIGENCE: Job = {
  file: "Orbit data room",
  steps: ["Issues by document", "Issues list"],
  result: [
    { name: "High risk", rows: [["The main software license ends if Orbit is sold", "Calder license, p. 7"], ["A guaranty of the old lease was never released", "Guaranty, p. 2"]] },
    { name: "Medium", rows: [["The supply contract has no signature from Harbor", "Harbor supply, p. 18"], ["Two contractors never assigned their work", "Contractor file, p. 4"]] },
    { name: "Seems missing", rows: [["2025 insurance certificates", "Named in the lease, p. 12"], ["Second amendment to the supply contract", "Harbor supply, p. 1"]] },
  ],
};

const DISCOVERY: Job = {
  file: "First set of requests: Reyes v. Harbor Lane",
  steps: ["Request list", "Draft responses"],
  result: [
    { name: "Request 4", rows: [["Overbroad: asks for every vehicle ever owned", ""], ["We’ll produce the truck’s repair records from 2024 on", ""], ["[CONFIRM] when the truck was bought", ""]] },
    { name: "Request 7", rows: [["Privileged: asks for emails with your lawyers", ""], ["We’ll list what’s held back on a privilege log", ""]] },
  ],
};

const LEASE: Job = {
  file: "12 Harbor St lease",
  steps: ["Lease abstract"],
  result: [
    { name: "Money", rows: [["Base rent: $18,400 a month, up 3% each year", "§ 4.1"], ["Deposit: $36,800", "§ 4.6"], ["Taxes and insurance: tenant pays 22%", "§ 4.4"]] },
    { name: "Dates", rows: [["Starts January 1, 2025", "§ 3.1"], ["Ends December 31, 2029", "§ 3.1"], ["One option to renew for five years", "§ 3.2"]] },
    { name: "Unusual", rows: [["Tenant replaces the roof if it fails", "§ 6.2"], ["Parking: Not stated", ""]] },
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
      { title: "Everything counts as confidential", tag: "High", at: "Section 1", on: [0, 0], why: "A chat over lunch would be covered. It’s hard to protect something you didn’t know was a secret.", next: { say: "See suggested wording", swap: true, text: "Confidential Information means information marked confidential, or confirmed in writing as confidential within 30 days." } },
      { title: "The duties never end", tag: "High", at: "Section 5", on: [0, 2], why: "You’d be tracking old files for good. A fixed term is easier to live with, and trade secrets can have their own rule.", next: { say: "See suggested wording", swap: true, text: "These duties end three years after disclosure, except for trade secrets." } },
      { title: "A broad no-hire promise", tag: "Medium", at: "Section 7", on: [0, 3], why: "It stops you hiring someone who answers a public job ad. People often ask for an exception.", next: { say: "See suggested wording", swap: true, text: "For one year, neither party will solicit the other’s employees. General job ads are allowed." } },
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
      { title: "The promises run out early", tag: "First", at: "Section 9.1", on: [0, 0], why: "Six months may end before the first full audit. That’s when a problem with the books would most likely turn up.", next: { say: "See a suggested change", swap: true, text: "Seller’s representations survive for 18 months after Closing, and tax representations until 60 days after the limitations period." } },
      { title: "Small losses add up to nothing", tag: "Second", at: "Section 9.4", on: [0, 2], why: "This is a true deductible, so the buyer absorbs the first $150,000. A “tipping basket” would pay from the first dollar once you pass the line.", next: { say: "See a suggested change", swap: true, text: "Once Losses exceed $42,000, Buyer may recover all Losses from the first dollar." } },
      { title: "No recovery beyond the escrow", tag: "Third", at: "Section 9.6", on: [0, 3], why: "As written, that could even cover fraud. Buyers usually ask for fraud to be carved out.", next: { say: "See a suggested change", swap: true, text: "The escrow is Buyer’s only source of recovery, except for fraud." } },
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
      { title: "Harbor supply", tag: "Consent needed", at: "Section 14.2", on: [0, 1], why: "The contract says a share sale counts as an assignment. Without consent, Harbor could end it on 30 days’ notice.", next: { say: "What to do next", text: "Ask Harbor for written consent early. It’s their decision, so they may want something in return." } },
      { title: "Pine Rd services", tag: "Unclear", at: "Section 11", on: [1, 1], why: "It bars assignment “by operation of law” and doesn’t mention a sale of shares. The answer can turn on how your deal is built, and on state law.", next: { say: "What to do next", text: "Have a lawyer read this one against the deal structure before you rely on it." } },
      { title: "Office lease", tag: "Notice only", at: "Section 17.4", on: [2, 1], why: "No consent is needed if the tenant’s net worth holds up. There’s still a notice due after closing.", next: { say: "What to do next", text: "Check the net worth test, then put the 10-day notice on the closing checklist." } },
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
      { title: "The software license ends on a sale", tag: "High", at: "Page 7", on: [0, 0], why: "The warehouse runs on this software. If the license stops at closing, so might the shipping.", next: { say: "Suggested action", text: "Ask Calder for written consent now, or for a new license that starts at closing." } },
      { title: "An old guaranty is still open", tag: "High", at: "Page 2", on: [1, 1], why: "The company moved out of Dock Ln, but nothing in the data room shows a release. It could still owe rent there.", next: { say: "Suggested action", text: "Ask the seller for the landlord’s written release." } },
      { title: "A contract nobody signed", tag: "Medium", at: "Page 18", on: [2, 1], why: "Harbor’s signature line is blank. There may be a signed copy somewhere else, so it’s worth asking.", next: { say: "Suggested action", text: "Request the signed page, or have Harbor confirm the contract in writing." } },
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
      { title: "He was on a call", tag: "Admission", at: "42:7", on: [0, 1], why: "It’s in his own words, so the digest keeps the quote as he said it.", next: { say: "Suggested follow-up", text: "Ask for his phone records from that hour." } },
      { title: "He was over the limit", tag: "Admission", at: "38:14", on: [1, 1], why: "The next answer puts the limit at 35, so the two belong together in the digest.", next: { say: "Suggested follow-up", text: "Compare it with the truck’s own speed data, if there is any." } },
      { title: "He’s vague about 911", tag: "Evasive", at: "51:9", on: [2, 3], why: "He remembers calling the office. He doesn’t remember if it came first.", next: { say: "Suggested follow-up", text: "The 911 log and his call list would settle the order." } },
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
      { title: "Driver reports soft brakes", tag: "Jan 8", at: "Repair log, p. 2", on: [0, 1], why: "This is the first mention of the problem in any file, four days before the crash.", next: { say: "See the conflict", text: "At his deposition the driver said January 10 (23:4). Both dates go on the conflicts list." } },
      { title: "Manager puts off the repair", tag: "Jan 9", at: "Email, p. 1", on: [1, 2], why: "It shows who knew, and that they chose to wait. That’s easy to miss when the email sits in a different folder.", next: { say: "See the people", text: "R. Doyle, manager. T. Marsh, driver." } },
      { title: "Crash on Mill Road", tag: "Jan 12", at: "Police report, p. 1", on: [2, 1], why: "The police report and the 911 log both describe the crash, so they share one row with two sources.", next: { say: "See the conflict", text: "The 911 log shows a call at 5:50 p.m., which is 20 minutes earlier than the police report." } },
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
      { title: "Request 4: every vehicle ever", tag: "Overbroad", at: "Page 3", on: [0, 0], why: "It has no time limit, and it covers trucks that have nothing to do with this crash.", next: { say: "Read the draft response", text: "“We object that this is overbroad in time and scope. We’ll produce the truck’s repair records from 2024 on, and we’re holding back older ones. [CONFIRM: date the truck was bought]”" } },
      { title: "Request 5: the driver’s logs", tag: "Answer it", at: "Page 3", on: [0, 1], why: "It’s narrow and clearly relevant. An objection here would only cost you credibility.", next: { say: "Read the draft response", text: "“We’ll produce the driver’s logs for January 2026. [CONFIRM: paper or electronic]”" } },
      { title: "Request 7: emails with lawyers", tag: "Privileged", at: "Page 3", on: [0, 3], why: "Part of this is fair to ask for. The emails with your lawyers aren’t.", next: { say: "Read the draft response", text: "“We object to producing communications with counsel, which are privileged. We’ll produce the other emails and list what we hold back on a privilege log.”" } },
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
      { title: "Renewal: one option, five years", tag: "Notice", at: "Section 3.2", on: [0, 1], why: "The abstract gives the option, how long it runs and how to use it.", next: { say: "Work out the date", text: "Counting back 180 days from December 31, 2029 gives July 4, 2029. Please confirm it against the lease and any amendments." } },
      { title: "Tenant replaces the roof", tag: "Unusual", at: "Section 6.2", on: [1, 1], why: "Tenants often repair a roof. Replacing one can cost more than a year’s rent, so it goes under unusual clauses.", next: { say: "Question for the client", text: "How old is the roof, and has anyone inspected it?" } },
      { title: "Rent rises 3% a year", tag: "Money", at: "Section 4.1", on: [0, 2], why: "It’s a fixed step, so there’s no index to look up.", next: { say: "Work out next year’s rent", text: "$18,400 a month becomes $18,952 in the first January after it starts." } },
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
      { title: "A non-compete with no limits", tag: "[VERIFY]", at: "Section 8", on: [0, 1], why: "It names no area and no kind of job. States treat these very differently, so check how Ohio courts read them today.", next: { say: "See suggested wording", swap: true, text: "For one year after leaving, Employee will not do similar work for a direct competitor within 25 miles of the office." } },
      { title: "The company owns every idea", tag: "[VERIFY]", at: "Section 10", on: [0, 2], why: "It reaches a weekend project that has nothing to do with work. Some states limit clauses like this.", next: { say: "See suggested wording", swap: true, text: "The Company owns ideas that relate to its business or are made with its time or equipment." } },
      { title: "Splitting the arbitration bill", tag: "[VERIFY]", at: "Section 12", on: [0, 3], why: "Arbitration can cost far more than a court filing fee. Making the employee pay half may put the whole clause at risk.", next: { say: "See suggested wording", swap: true, text: "Disputes go to arbitration, and the Company pays the arbitrator’s fees." } },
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
      { title: "It gives up future claims", tag: "Red flag", at: "Section 4", on: [0, 1], why: "She’d be waiving claims over things that haven’t happened yet.", next: { say: "Read the reply", text: "“Could we limit the release to claims up to the signing date?”" } },
      { title: "Five days is very short", tag: "Red flag", at: "Section 6", on: [0, 2], why: "It’s little time to get advice. If she’s 40 or over, federal law sets longer review periods for age claims, so check which ones apply.", next: { say: "Read the reply", text: "“Ms. Cole would like 21 days to review the agreement.”" } },
      { title: "Only she has to stay polite", tag: "Red flag", at: "Section 9", on: [0, 3], why: "The company makes no promise in return, and that can matter when a new employer calls.", next: { say: "Read the reply", text: "“Could this section apply to both sides, with a neutral reference?”" } },
    ],
  },
};

/** Look at the second finding, open what to do about it, then the third. */
const readMoves = (second: string, open: string, third: string): Move[] => [
  { say: second, click: ".u-finds button:nth-of-type(2)", hold: 2600 },
  { say: open, click: ".u-next", hold: 3200 },
  { say: third, click: ".u-finds button:nth-of-type(3)", hold: 2600 },
  { say: "Open that one too", click: ".u-next", hold: 3200 },
];

export const CASE_CONTENT: Record<UseSlug, PlatformContent> = {
  "nda-review": {
    title: "AI NDA review: risks, reasons and suggested edits · Whitlock",
    description: "Whitlock lists an NDA’s key terms, rates the risky ones and suggests wording to send back, with the section for each. Try a made-up NDA.",
    h1: "NDA review that ends with wording you can send back",
    lede: "NDAs look the same until one of them isn’t. Whitlock lists the key terms, points out what’s one-sided and drafts the edit, so you can spend your time on the ones that need it.",
    demo: <ReadDemo doc={READ["nda-review"]} />,
    moves: readMoves("See why it matters", "Get the wording", "Check the next risk"),
    pointsTitle: "A careful first read, every time",
    points: [
      { clip: "redline", title: "Take the edits into Word", text: "Open the NDA in Word with the Whitlock add-in, and the fixes you accept go in as tracked changes with a reason beside each." },
      { clip: "verify", title: "Check a whole stack", text: "Signed NDAs pile up. Put them in a review table and ask each one the same questions, such as when it ends and which law applies." },
      { clip: "build", title: "Make it read your way", text: "The ready-made version reads for the side receiving information. If you usually share it, change that one sentence and save your own version." },
    ],
    second: { title: "Run it from start to finish", text: "The first step collects the key terms. The second uses them to rate the risks and suggest edits.", demo: <WorkflowDemo job={NDA} />, moves: runMoves("Read the risks", "Check the key terms") },
    stepsTitle: "Review your first NDA",
    steps: [
      { title: "Pick one you’ve already reviewed", text: "You’ll know right away whether Whitlock caught what you did." },
      { title: "Say which side you’re on", text: "Check the second step names the right party. An edit that helps one side can hurt the other." },
      { title: "Read the high risks first", text: "Open those sections yourself. Whitlock can misjudge a term that makes sense for your deal." },
      { title: "Send your edits", text: "Copy the wording you like, or apply it in Word. You decide what goes back." },
    ],
    photo: GALLERY.citing,
    faq: [
      { q: "Can it use our own NDA standards?", a: "Yes. In Word, Whitlock can check a contract against your playbook, which is your firm’s list of terms you accept. You can also write your rules straight into this workflow’s steps." },
      { q: "Does it work for one-way and mutual NDAs?", a: "Yes, both. For a one-way NDA, make sure the step names the side you represent, because that changes which terms count as risky." },
      { q: "What if a term isn’t in the NDA?", a: "The key terms list says “Not stated”. That’s worth reading, since a missing end date or governing law can matter as much as a bad one." },
      SCANS,
    ],
    related: ["redlining-and-matter-email", "document-review-matrix", "practice-workflows"],
  },

  "purchase-agreement-review": {
    title: "AI purchase agreement review for buyers · Whitlock",
    description: "Whitlock sums up a stock or asset purchase agreement in one table, then lists the buyer’s issues with the section, the reason and a suggested change.",
    h1: "Purchase agreement review, with the buyer’s issues in order",
    lede: "The price is on page one, and the parts that decide what you really get are spread over the next sixty. Whitlock puts the deal in one table, then lists what a buyer should push back on.",
    demo: <ReadDemo doc={READ["purchase-agreement-review"]} />,
    moves: readMoves("See the second issue", "Suggest a change", "Look past the escrow"),
    pointsTitle: "From first read to closing",
    points: [
      { clip: "terms", title: "The deal in one table", text: "Price, escrow, closing conditions, cap and basket sit side by side with their sections. A basket is the amount of loss a buyer absorbs before a claim counts." },
      { clip: "redline", title: "Changes the other side can read", text: "Take the points you agree with into Word, where each edit is a tracked change with its reason in a comment." },
      { clip: "closing", title: "A checklist from the same document", text: "Whitlock can list every consent, certificate and payment the agreement asks for, with who’s responsible for each." },
    ],
    second: { title: "Get the summary and the issues", text: "One run gives you both. The issues come with the most important first, so a short call can still cover what matters.", demo: <WorkflowDemo job={PURCHASE} />, moves: runMoves("Read the issues", "See the summary") },
    stepsTitle: "Work through a new draft",
    steps: [
      { title: "Run it on the first draft", text: "The table helps everyone on the deal team start from the same facts." },
      { title: "Sort the issues with your client", text: "Whitlock ranks them by its own reading. Your client may care more about speed than about the basket." },
      { title: "Compare the next draft", text: "The Compare two agreements workflow shows what moved between versions, clause by clause." },
      { title: "Start the checklist early", text: "Consents take the longest, so begin asking while the draft is still going back and forth." },
    ],
    photo: GALLERY.formal,
    faq: [
      { q: "Can it review for the seller?", a: "Yes, after one change. The issues step says “Acting for the buyer”, so edit it to say seller and save your version. The deal table works for either side." },
      { q: "Does it work for stock and asset deals?", a: "Yes. The summary says which kind it is, because that affects what comes with the business and what stays behind." },
      { q: "Will it read the schedules?", a: "Only if they’re in the file you choose. Disclosure schedules often hold the real exceptions, so it helps to combine them with the agreement or ask about them in the same Vault." },
      { q: "Is it a replacement for reading the agreement?", a: "No. It’s a faster way in. Defined terms can change what a clause means, so please read the sections behind each issue before you rely on it." },
    ],
    related: ["work-product-drafting", "redlining-and-matter-email", "matter-intelligence"],
  },

  "change-of-control-review": {
    title: "AI change-of-control review across every contract · Whitlock",
    description: "Whitlock reads each contract in a deal for change of control, assignment and consent terms, then lists which ones need consent before closing.",
    h1: "Change-of-control review across every contract in the deal",
    lede: "One forgotten consent can hold up a closing. Whitlock reads each contract for assignment and change of control terms, quotes the clause and lists who you’ll need to ask.",
    demo: <ReadDemo doc={READ["change-of-control-review"]} />,
    moves: readMoves("Open the unclear one", "Plan what to do", "Check the lease"),
    pointsTitle: "Know who to ask, and when",
    points: [
      { clip: "consent", title: "Yes, no or unclear", text: "Each contract gets an answer. “Unclear” is there on purpose, because a clause that could go either way is one for a lawyer to read." },
      { clip: "closing", title: "Consents on the closing list", text: "Add each one to the closing checklist, then mark it requested and received as the letters come back." },
      { clip: "verify", title: "Share out the checking", text: "For a big data room, use a review table instead. Colleagues can each take some rows and mark them verified." },
    ],
    second: { title: "See the consent table", text: "The first step finds the clauses. The second sorts them into contracts that need consent and ones to look at again.", demo: <WorkflowDemo job={CONSENTS} />, moves: runMoves("See who must consent", "Check the unclear one") },
    stepsTitle: "Before you sign",
    steps: [
      { title: "Put the contracts in one Vault", text: "Add the amendments too. A consent term is often added later." },
      { title: "Run the check early", text: "You’re waiting on other people’s signatures, so a week’s head start is worth a lot." },
      { title: "Read the unclear ones yourself", text: "Whether a clause is triggered can depend on the deal’s structure, and Whitlock only sees the contract." },
      { title: "Ask for the consents", text: "Start with the contracts the business can’t run without." },
    ],
    photo: GALLERY.smiling,
    faq: [
      { q: "What counts as a change of control?", a: "It depends on the contract. Some mean a sale of more than half the shares, and others include a merger or a new board. The table has a column for what sets each clause off." },
      { q: "What does it do when a contract says nothing?", a: "It writes “None found”. That’s a good sign, but it isn’t proof, so please check your most valuable contracts by hand." },
      { q: "Does an assignment clause cover a stock sale?", a: "Often it doesn’t, because the company that signed the contract stays the same. Some clauses are written to cover it anyway, and courts differ on mergers. This is a point for a lawyer who knows the deal." },
      LIMITS,
    ],
    related: ["document-review-matrix", "work-product-drafting", "matter-intelligence"],
  },

  "diligence-issues-lists": {
    title: "AI due diligence issues lists, sorted by risk · Whitlock",
    description: "Tell Whitlock what your client cares about. It reads the data room, lists issues by risk with the page, and names documents that seem to be missing.",
    h1: "A due diligence issues list that starts with what your client cares about",
    lede: "A data room answers every question except the one you should have asked. Tell Whitlock what worries your client. It reads the files, ranks what it finds and tells you what seems to be missing.",
    demo: <ReadDemo doc={READ["diligence-issues-lists"]} />,
    moves: readMoves("Open the guaranty", "See what to do", "Find the blank signature"),
    pointsTitle: "Less sorting, more judgment",
    points: [
      { clip: "risk", title: "The worst news first", text: "Each issue gets a risk level and a suggested action. High-risk items come first, so nobody has to dig for them." },
      { clip: "consent", title: "A closer look at consents", text: "Run the change of control check on the same Vault for a full table of who must agree to the deal." },
      { clip: "wall", title: "The deal team only", text: "Choose who can open the data room’s Vault. An ethical wall keeps out anyone with a conflict, admins included." },
    ],
    second: { title: "Read the data room", text: "First Whitlock goes file by file. Then it turns the findings into one list, and ends with documents the others mention that it couldn’t find.", demo: <WorkflowDemo job={DILIGENCE} />, moves: runMoves("See the high risks", "Read the medium ones", "Find what’s missing") },
    stepsTitle: "Take on a data room",
    steps: [
      { title: "Drop in the zip", text: "The files go into a Vault for the deal, and you don’t have to unpack them first." },
      { title: "Write down the worry", text: "“Will the big customers stay?” gives you a better list than “review everything”." },
      { title: "Work in batches", text: "One run has a size limit. A Vault for leases and another for customer contracts often reads better too." },
      { title: "Ask the seller", text: "The missing documents make a good first request list. Check first that they aren’t filed under another name." },
    ],
    photo: GALLERY.focus,
    faq: [
      { q: "How does it decide what’s high risk?", a: "It uses its own judgment, along with what you said the client cares about. Treat the levels as a reading order, and change any you disagree with." },
      { q: "Can several people work on the review?", a: "Yes. Use a review table for that. You can assign files, leave comments and mark each row verified or flagged." },
      { q: "Can I get the list into Word?", a: "Yes. When the run is done, download it as a Word file and edit it into your own report." },
      LIMITS,
    ],
    related: ["document-review-matrix", "matter-intelligence", "practice-workflows"],
  },

  "deposition-digests": {
    title: "AI deposition summaries with page and line · Whitlock",
    description: "Whitlock turns a deposition transcript into a digest by topic, with page and line numbers, key admissions and follow-up questions to ask next.",
    h1: "Deposition digests with the page and line for every point",
    lede: "Two hundred pages of testimony might hold five answers that matter. Whitlock sums it up by topic, keeps the witness’s own words for the important ones and shows you where to find them.",
    demo: <ReadDemo doc={READ["deposition-digests"]} />,
    moves: readMoves("Find the speed", "Plan a follow-up", "Spot a vague answer"),
    pointsTitle: "Ready for the next step in the case",
    points: [
      { clip: "depo", title: "Admissions you can quote", text: "Each one has its page and line, so you can drop it into a motion or read it back at trial." },
      { clip: "conflict", title: "Set it against the file", text: "Put the transcript with the other documents and build a chronology. It lists the places where the witness and the records disagree." },
      { clip: "draft", title: "From testimony to a motion", text: "Ask for a draft that uses the admissions, then lay it out on court paper. Check each quote against the transcript before you file." },
    ],
    second: { title: "Digest a transcript", text: "You get the summary by topic, then a second list with admissions, shaky answers and what to ask for next.", demo: <WorkflowDemo />, moves: runMoves("See admissions", "Plan next steps") },
    stepsTitle: "Digest your first transcript",
    steps: [
      { title: "Use a file with page and line numbers", text: "Whitlock can only cite what it can see, and some exports drop the numbers." },
      { title: "Read the topics", text: "They follow the testimony, so a topic that comes up twice may cover pages that are far apart." },
      { title: "Check the admissions", text: "Look up each quote. A “yes” can mean something else once you’ve read the question." },
      { title: "Use the follow-ups", text: "They’re handy for the next witness, or for a letter asking for documents." },
    ],
    photo: GALLERY.portrait,
    faq: [
      { q: "Can it handle a full-day transcript?", a: "Usually, yes. There’s a limit on how much text fits in one run. If yours is too long, Whitlock says so, and you can split it by volume." },
      { q: "Does it work with a condensed transcript?", a: "A version with four pages on each sheet can confuse the page numbers. The full-size transcript is a safer choice." },
      { q: "Will it catch every inconsistency?", a: "No, and please don’t count on that. It’s good at finding answers that shift within a transcript. Weighing a witness is still your job." },
      { q: "Can I change the topics?", a: "Yes. Edit the first step to list the topics you want, such as training, hours and the crash itself, and save it as your own version." },
    ],
    related: ["matter-intelligence", "work-product-drafting", "practice-workflows"],
  },

  "case-chronologies": {
    title: "AI case chronologies with sources and conflicts · Whitlock",
    description: "Whitlock pulls dated events out of every file in a case, puts them in order with their sources, and lists where the documents disagree.",
    h1: "Case chronologies that show where the documents disagree",
    lede: "The story of a case is scattered over emails, logs and testimony. Whitlock puts the events in order, names the file and page for each, and tells you when two of them don’t match.",
    demo: <ReadDemo doc={READ["case-chronologies"]} />,
    moves: readMoves("Find the email", "See who’s in it", "Check the crash"),
    pointsTitle: "One timeline for the whole team",
    points: [
      { clip: "timeline", title: "Events from every file", text: "An email about the brakes lands between the repair log and the crash, where it means something." },
      { clip: "conflict", title: "A list of what doesn’t match", text: "Different dates for the same event go on their own list. They’re often the best questions for a deposition." },
      { clip: "wall", title: "Seen by the right people", text: "Work product stays in the matter. You choose who can open it, and a wall can block anyone with a conflict." },
    ],
    second: { title: "Build one from a Vault", text: "Whitlock lists the events in each document, then merges them. When two files describe the same event, they share a row.", demo: <WorkflowDemo job={CHRONOLOGY} />, moves: runMoves("Read the timeline", "Find the conflicts") },
    stepsTitle: "Build a chronology you can use",
    steps: [
      { title: "Gather the dated documents", text: "Emails, logs, invoices and testimony work best. Photos and scans without text won’t add anything." },
      { title: "Run it, then read the conflicts", text: "A wrong date in one file can bend the whole story, so clear these up first." },
      { title: "Trim it", text: "You’ll get more events than you need. Keep the full version and cut a copy down for the brief." },
      { title: "Run it again as files arrive", text: "New productions change the story. A fresh run picks up what’s been added to the Vault." },
    ],
    photo: GALLERY.laptops,
    faq: [
      { q: "Should I use this workflow or the Facts page?", a: "The workflow is quick, and you get one document at the end. The Facts page suits a longer case, because it keeps people, dates and events up to date, and lets you correct them and ask who knew what, and when." },
      { q: "What happens to events without an exact date?", a: "Whitlock uses the date as the document gives it, such as “early January”. Give those a second look, since their place in the order is a guess." },
      { q: "Can I send it to an expert or co-counsel?", a: "Yes. Download it as a Word file. Read it first, because a chronology can give away what your team thinks is important." },
      LIMITS,
    ],
    related: ["matter-intelligence", "work-product-drafting", "medical-chronologies"],
  },

  "discovery-responses": {
    title: "AI discovery responses and objections: first drafts · Whitlock",
    description: "Whitlock lists each discovery request, suggests objections with a reason, and drafts a response from your client’s facts for a lawyer to edit.",
    h1: "Discovery responses and objections, drafted one request at a time",
    lede: "Sixty requests, and most of them need the same careful thought. Whitlock drafts a response to each from the facts you give it, suggests objections that may fit and marks what only your client can answer.",
    demo: <ReadDemo doc={READ["discovery-responses"]} />,
    moves: readMoves("Pick an easy one", "Read the draft", "Handle privilege"),
    pointsTitle: "A better first draft than last case’s template",
    points: [
      { clip: "objection", title: "Objections with a reason", text: "Each comes with one line on why it may fit this request. If you can’t defend the reason, take the objection out." },
      { clip: "draft", title: "Laid out for the court", text: "Turn the finished run into a court-format Word file. The date and signature are left blank for you." },
      { clip: "wall", title: "Privileged files stay put", text: "Keep them in a Vault that only the case team can open, and check your draft doesn’t describe them by accident." },
    ],
    second: { title: "Go from requests to drafts", text: "Add the requests and a few lines on your client’s position. The first step lists every request, and the second answers them.", demo: <WorkflowDemo job={DISCOVERY} />, moves: runMoves("Read Request 4", "Read Request 7") },
    stepsTitle: "Answer your next set",
    steps: [
      { title: "Calendar the due date yourself", text: "This workflow doesn’t work it out. It’s 30 days after service for many federal requests, and other courts and agreements can differ." },
      { title: "Write down the facts", text: "A short paragraph on what happened and what your client has is enough to start. More detail gives you better drafts." },
      { title: "Send the [CONFIRM] notes to your client", text: "They make a ready list of questions, so one email can cover them all." },
      { title: "Cut the objections that don’t belong", text: "Then say whether you’re holding anything back because of the ones you keep. Federal Rule 34 asks for that in responses to document requests." },
    ],
    photo: GALLERY.stone,
    faq: [
      { q: "Does it handle interrogatories and requests for admission?", a: "Yes. It works out whether each one is an interrogatory, a request for production or a request for admission. Take special care with admissions, since a late or careless answer can count against your client." },
      { q: "Will it write boilerplate objections?", a: "It can suggest more than you need, because it lists anything that may fit. Courts often dislike stock objections, so keep the ones that suit the request and explain them." },
      { q: "Can it search our documents for the answers?", a: "This workflow uses the facts you type in. To look through the case file, ask a question in the matter’s Vault, then paste what you find into the facts." },
      { q: "Who signs the responses?", a: "You do, or your client where the rules call for it. Whitlock never signs, serves or files anything." },
    ],
    related: ["work-product-drafting", "matter-intelligence", "practice-workflows"],
  },

  "lease-abstracts": {
    title: "AI lease abstraction: key terms with sections · Whitlock",
    description: "Whitlock turns a commercial lease into a one-page abstract with rent, options, repairs and unusual clauses, and the section number for each term.",
    h1: "Lease abstracts with the section behind every term",
    lede: "Somebody will ask who pays for the roof, and the answer is on page 14. Whitlock puts the terms people ask about on one page, with the section for each, so you only read the long version when you need to.",
    demo: <ReadDemo doc={READ["lease-abstracts"]} />,
    moves: readMoves("Spot the odd clause", "Know what to ask", "Check the rent"),
    pointsTitle: "From one lease to the whole portfolio",
    points: [
      { clip: "abstract", title: "What’s there, and what isn’t", text: "A missing term says “Not stated”. That can be a useful finding, such as a lease that never mentions parking." },
      { clip: "reminder", title: "Dates that won’t slip by", text: "Put signed leases in a tracked Vault, and the team hears about key dates 90, 30 and 7 days ahead." },
      { clip: "table", title: "Every lease, one question", text: "For a portfolio, use a review table. Each lease gets a row, and the finished table goes to Excel with its quotes." },
    ],
    second: { title: "Abstract a lease", text: "It’s a single step, so it’s a good first workflow to try. Look at the unusual clauses first.", demo: <WorkflowDemo job={LEASE} />, moves: runMoves("See the money", "Check the dates", "Read the odd ones") },
    stepsTitle: "Abstract your next lease",
    steps: [
      { title: "Combine the lease and amendments", text: "An abstract of the original can be wrong the day it’s made, if an amendment changed the rent." },
      { title: "Add your own terms", text: "The list is written in the step. Put in what your clients ask about, such as signage, parking or exclusives." },
      { title: "Check the money and the dates", text: "Those are the two that hurt most when they’re wrong, so read those sections yourself." },
      { title: "Share the abstract", text: "Download it for Word, and keep it in the matter with the lease it came from." },
    ],
    photo: GALLERY.home,
    faq: [
      { q: "Can it abstract hundreds of leases?", a: "Use a review table for that. It reads each lease on its own, up to 20 questions at a time, and keeps a quote and page for every answer." },
      { q: "Can I use our firm’s abstract form?", a: "Yes. Edit the step so it lists your terms in your order, then save it. Everyone at the firm can use that version." },
      { q: "Does it work out the renewal deadline?", a: "The abstract gives the terms. The Lease renewal deadlines workflow goes further and works out each notice date, with unclear ones marked [VERIFY]. Please check a date before you calendar it." },
      SCANS,
    ],
    related: ["document-review-matrix", "practice-workflows", "matter-intelligence"],
  },

  "employment-agreement-review": {
    title: "AI employment agreement review, by state · Whitlock",
    description: "Tell Whitlock where someone works. It lists an employment agreement’s key terms, flags ones that may not hold up there and suggests a fix.",
    h1: "Employment agreement review that asks where the person works",
    lede: "The same non-compete can be routine in one state and useless in the next. Whitlock lists the key terms, flags the ones that may not hold up where the employee works and marks every point of law for you to check.",
    demo: <ReadDemo doc={READ["employment-agreement-review"]} />,
    moves: readMoves("Look at the ideas clause", "Suggest a fix", "Check the arbitration"),
    pointsTitle: "For either side of the table",
    points: [
      { clip: "flags", title: "Flags tied to the state", text: "You say where the employee works, and the second step reads the terms with that in mind." },
      { clip: "redline", title: "Fixes you can mark up", text: "Each flag has a suggested change. In Word, the ones you accept go in as tracked changes." },
      { clip: "wall", title: "Pay details kept close", text: "Salaries and side letters are sensitive. Choose who can open the matter, and block anyone who shouldn’t." },
    ],
    second: { title: "Run the check", text: "First come the key terms, from pay to dispute resolution. Then the flags, each with the section and a suggested fix.", demo: <WorkflowDemo job={AGREEMENT} />, moves: runMoves("See the flags", "Read the key terms") },
    stepsTitle: "Check an agreement",
    steps: [
      { title: "Find out where they’ll work", text: "For someone remote, that’s usually where they live. Ask if they plan to move." },
      { title: "Run it before anyone signs", text: "It’s much easier to fix a clause now than to argue about it when they leave." },
      { title: "Look up each [VERIFY]", text: "The mark means Whitlock is raising a point of law it can’t settle. Check it against current law in that state." },
      { title: "Explain it to the client", text: "The Client update email workflow can turn your notes into a short message that starts with the bottom line." },
    ],
    photo: GALLERY.associate,
    faq: [
      { q: "Does it know current non-compete law?", a: "Please don’t assume so. These rules change often, and what Whitlock knows can be out of date. It’s there to point at the clause, and you confirm the law." },
      { q: "Can I use it for contractors?", a: "Yes, though the key terms are written for employees. Change the first step to cover things like who controls the work, since that affects whether someone is really a contractor." },
      { q: "Can it check a whole set of agreements?", a: "Yes. Put them in a review table and ask about the non-compete, notice and bonus. The one that doesn’t match the others tends to stand out." },
      { q: "Does it work outside the United States?", a: "You can enter a country instead of a state. Take extra care with the results, and have someone who practices there check them." },
    ],
    related: ["redlining-and-matter-email", "document-review-matrix", "practice-workflows"],
  },

  "severance-review": {
    title: "AI severance agreement review and reply · Whitlock",
    description: "Whitlock sums up a severance offer, lists red flags for the employee and drafts a short, polite email asking the employer for changes.",
    h1: "Severance agreement review, with the reply already started",
    lede: "Your client has a few days, a new worry and eight pages to sign. Whitlock sums up the offer, lists the red flags and drafts a polite email asking for better terms.",
    demo: <ReadDemo doc={READ["severance-review"]} />,
    moves: readMoves("Check the time to sign", "Read the reply", "Look at the promise"),
    pointsTitle: "A calmer first call with your client",
    points: [
      { clip: "reply", title: "A reply that keeps the door open", text: "The draft picks the three to five points that matter most and stays under 300 words. Employers tend to answer a short, reasonable ask." },
      { clip: "build", title: "Work for the employer instead?", text: "Change the steps to look for terms that may not hold up, then save your own version for company clients." },
      { clip: "wall", title: "A sensitive file, kept that way", text: "Health, pay and complaints can all come up. Only the people you choose can open the matter." },
    ],
    second: { title: "Review it, then answer it", text: "The first step sums up the payment, release and deadlines. The second turns the biggest red flags into an email.", demo: <WorkflowDemo job={SEVERANCE} />, moves: runMoves("See the red flags", "Read the reply") },
    stepsTitle: "Help a client with an offer",
    steps: [
      { title: "Note the deadline first", text: "Ask when your client got the offer, because the clock may already be running." },
      { title: "Run the review", text: "Then look for any earlier agreement it mentions. An old non-compete can come back through one line in the new document." },
      { title: "Ask what matters to them", text: "Some people want more money. Others care about the reference, or health cover until the next job." },
      { title: "Edit the email, then send it", text: "Put it in your voice and take out anything your client doesn’t want to raise. Whitlock doesn’t send it for you." },
    ],
    photo: GALLERY.phone,
    faq: [
      { q: "Does it check the review period?", a: "It lists the time to review and to change your mind, if the agreement gives them. Federal law sets minimum periods for age claims by workers who are 40 or over, and some states add their own. Please check which apply." },
      { q: "Can it say whether the offer is fair?", a: "No. It can point out what’s missing or one-sided. What’s fair depends on the job, the history and your client’s other options." },
      { q: "Can it look at claims my client may have?", a: "This workflow only reads the agreement. To explore claims, put the emails and reviews in a Vault and ask about them there." },
      { q: "Is my client’s information kept private?", a: "You choose who can open the matter’s files, and your content isn’t used to train AI models. Upload only what the review needs." },
    ],
    related: ["practice-workflows", "redlining-and-matter-email", "matter-intelligence"],
  },
};

export const CASE_EXTRAS: Record<UseSlug, Extra> = {
  "nda-review": {
    shows: [],
    people: [
      { role: "In-house lawyers", text: "Give the tenth NDA of the week the same attention as the first.", photo: "typing" },
      { role: "Associates", text: "Bring a partner three real issues, with the wording to fix them.", photo: "smiling" },
      { role: "Contract managers", text: "Sort the routine ones from the ones a lawyer needs to see.", photo: "plants" },
    ],
    wide: "handshake",
  },
  "purchase-agreement-review": {
    shows: [],
    people: [
      { role: "Deal partners", text: "Walk into the call knowing the cap, the basket and the escrow without turning a page.", photo: "steps" },
      { role: "Associates", text: "Build the issues list from a ranked first pass, then add what only you know about the deal.", photo: "desk" },
      { role: "Smaller firms", text: "Take on a longer agreement without needing a full team to read it.", photo: "paralegal" },
    ],
    wide: "meeting",
  },
  "change-of-control-review": {
    shows: [],
    people: [
      { role: "Buyers’ lawyers", text: "Find out before signing which contracts could walk away.", photo: "street" },
      { role: "Sellers’ lawyers", text: "Know what the buyer’s side will ask about, and start on the consents first.", photo: "thinking" },
      { role: "Paralegals", text: "Keep one list of who’s been asked, who’s answered and who needs a nudge.", photo: "administrator" },
    ],
    wide: "three",
  },
  "diligence-issues-lists": {
    shows: [],
    people: [
      { role: "Associates", text: "Spend the week on the ten contracts that matter, and give the other ninety a quick check.", photo: "red" },
      { role: "Deal leads", text: "See the risks in order early, while there’s still time to change the price.", photo: "formal" },
      { role: "Paralegals", text: "Send the seller a list of what’s missing on day one.", photo: "lookout" },
    ],
    wide: "office",
  },
  "deposition-digests": {
    shows: [],
    people: [
      { role: "Trial lawyers", text: "Find the answer you half remember, with the page and line to go with it.", photo: "listening" },
      { role: "Associates", text: "Turn a day of testimony into something the partner can read over coffee.", photo: "drafting" },
      { role: "Paralegals", text: "Start from a digest by topic, then add your notes on exhibits.", photo: "administrator" },
    ],
    wide: "clipboard",
  },
  "case-chronologies": {
    shows: [],
    people: [
      { role: "Lawyers joining late", text: "Read the case in order, before you read it folder by folder.", photo: "partner" },
      { role: "Paralegals", text: "Skip the retyping, and spend the time checking the dates that matter.", photo: "phone" },
      { role: "Trial teams", text: "Agree on one version of events, and know which parts the other side will fight.", photo: "citing" },
    ],
    wide: "pair",
  },
  "discovery-responses": {
    shows: [],
    people: [
      { role: "Associates", text: "Edit sixty drafts instead of starting sixty times.", photo: "typing" },
      { role: "Partners", text: "Look over the objections with the reason beside each one.", photo: "partner" },
      { role: "Clients", text: "Answer one clear list of questions, instead of a call for every request.", photo: "home" },
    ],
    wide: "judge",
  },
  "lease-abstracts": {
    shows: [],
    people: [
      { role: "Real estate lawyers", text: "Answer a landlord’s question in the time it takes to find the lease.", photo: "calling" },
      { role: "Paralegals", text: "Abstract to one format, whoever does the work.", photo: "desk" },
      { role: "Asset managers", text: "Read one page, and know which section to ask your lawyer about.", photo: "stone" },
    ],
    wide: "walking",
  },
  "employment-agreement-review": {
    shows: [],
    people: [
      { role: "Lawyers for employees", text: "Show a new client what they’re agreeing to, one clause at a time.", photo: "smiling" },
      { role: "Lawyers for employers", text: "Find the old template language that doesn’t suit the new state.", photo: "steps" },
      { role: "HR teams", text: "Know which offers need a lawyer before they go out.", photo: "answering" },
    ],
    wide: "welcome",
  },
  "severance-review": {
    shows: [],
    people: [
      { role: "Employment lawyers", text: "Give a worried client a clear picture on the first call.", photo: "lookout" },
      { role: "Solo lawyers", text: "Handle a short deadline without dropping everything else that day.", photo: "portrait" },
      { role: "Legal clinics", text: "Help more people read what they’ve been asked to sign.", photo: "listening" },
    ],
    wide: "client",
  },
};

/** The page that leads to all of them. */
export const CASES_OVERVIEW: PlatformContent = {
  title: "What law firms use Whitlock for: 10 jobs to try · Whitlock",
  description: "See ten jobs Whitlock helps lawyers with, from NDA review and deposition digests to lease abstracts, each with a demo and its real steps.",
  h1: "Ten legal jobs you can hand over for a first draft",
  lede: "Each one has a demo you can click through and the real steps Whitlock follows. Start with something you did last week, so you can judge how well it does.",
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
    { say: "Pick a document", click: ".q-pick button:nth-of-type(3)", hold: 1200 },
    { say: "Run it", click: ".f-run", hold: 900 },
    { say: "Plan next steps", click: ".f-tabs button:nth-of-type(2)", after: ".f-out[data-on]", hold: 2800 },
    { say: "Try a lease", click: ".q-pick button:nth-of-type(5)", hold: 1200 },
    { say: "Run that one", click: ".f-run", hold: 4200 },
  ],
  pointsTitle: "What you can expect from each one",
  points: [
    { clip: "check", title: "Easy to check", text: "Results name the section, page or line. When Whitlock isn’t sure, it says so with a note such as [VERIFY] or [CONFIRM]." },
    { clip: "build", title: "Easy to change", text: "Every step is a few sentences in plain English. Edit them to match how your firm works, and save your version." },
    { clip: "draft", title: "Ready for Word", text: "Download a finished run as a Word file, or lay it out on court paper when it’s going to a judge." },
  ],
  stepsTitle: "Try your first one",
  steps: [
    { title: "Start with a short document", text: "An NDA or a severance offer takes minutes to check by hand, so you’ll soon know if you trust the result." },
    { title: "Look over the plan", text: "Before a run, Whitlock shows the files it will read, the steps and about how long it will take." },
    { title: "Get on with something else", text: "The run carries on if you close the page." },
    { title: "Mark what it missed", text: "Then add that to the step. Your next run will ask for it." },
  ],
  photo: GALLERY.thinking,
  faq: [
    { q: "What if my job isn’t on the list?", a: "There are more ready-made workflows on the Practice Workflows page. You can also describe a job in your own words, and Whitlock sets up the steps for you to look over." },
    { q: "Do these cost extra?", a: "No. The workflows come with every plan. Plans differ in how much AI and storage you get." },
    { q: "Can I send the result straight to a client?", a: "Please don’t. It’s a first draft, and it can be wrong. A lawyer should check it against the document before it leaves the firm." },
    LIMITS,
  ],
  related: ["practice-workflows", "document-review-matrix", "matter-intelligence"],
};

export const CASES_EXTRA: Extra = {
  shows: [],
  people: [
    { role: "Solo lawyers", text: "Get a second pair of eyes on a document when there’s nobody down the hall to ask.", photo: "home" },
    { role: "Associates", text: "Skip the blank page, and put your hours into the parts that need thought.", photo: "portrait" },
    { role: "Paralegals", text: "Do the first pass in the same format each time, so the lawyer knows where to look.", photo: "smiling" },
  ],
  wide: "leaning",
};
