import type { IndustrySlug } from "@/lib/industries";
import { PRIVATE, type Brief, type LearnBrief } from "./brief";
import { NO_REAL_RECORDS, REAL_RECORDS, SCANS } from "./pages";

export const INDUSTRY_CONTENT: Record<IndustrySlug, LearnBrief> = {
  energy: {
    title: "AI for energy lawyers · Whitlock",
    description: "Whitlock helps energy lawyers compare land leases, follow new federal rules and keep track of notice dates.",
    h1: "Compare every land lease and track each notice date",
    lede: "Whitlock reads the leases for all your sites, puts the terms in one table and reminds you before each date.",
    doesTitle: "Every site, in one place",
    does: [
      { clip: "land", title: "Who removes the equipment at each site?", text: "Ask once and read the answer for every lease, with the exact clause beside it. If a lease does not say, the table shows that." },
      { clip: "rule-energy", title: "New federal rules, matched to your contracts", text: "Pick a topic such as solar projects. Whitlock checks the Federal Register each day and lists the contracts a new rule may affect." },
      { clip: "reminder-land", title: "Notice dates, before they pass", text: "Whitlock takes the dates from the leases you track. Your team is reminded 90, 30 and 7 days before each one." },
    ],
    steps: "From land leases to one table in three steps",
    how: [
      { title: "Add the leases", text: "Upload the agreements for each site." },
      { title: "Ask your questions", text: "Rent, term, removal duties: write what you need to know." },
      { title: "Check the table", text: "Open the quote behind any answer, then download it for Excel." },
    ],
    faq: [
      { q: "Which contracts can Whitlock review?", a: "Any contract in PDF or Word, such as land leases, power purchase agreements and construction contracts." },
      { q: "Can we choose which terms to compare?", a: "Yes. You write the questions, and Whitlock answers each one for every contract." },
      PRIVATE,
    ],
    learn: ["document-review-matrix", "lease-abstracts", "change-of-control-review"],
  },

  healthcare: {
    title: "AI for healthcare lawyers · Whitlock",
    description: "Whitlock helps healthcare lawyers compare privacy agreements, correct vendor contracts and follow new federal rules.",
    h1: "Bring vendor privacy agreements in line with your standards",
    lede: "Whitlock checks each agreement against your rules and writes the edits as tracked changes in Word.",
    care: NO_REAL_RECORDS,
    doesTitle: "Every vendor, held to the same standard",
    does: [
      { clip: "breach", title: "How fast must each vendor report a breach?", text: "Ask once and see the answer for every agreement you have signed. The one that allows 60 days is easy to spot." },
      { clip: "redline-privacy", title: "The fix, written into the draft", text: "Where a clause falls short of your standard, Whitlock writes the replacement. You accept or reject each change in Word." },
      { clip: "rule-health", title: "New privacy rules, matched to your contracts", text: "Pick a topic such as data privacy. Whitlock checks the Federal Register each day and lists the contracts a new rule may affect." },
    ],
    steps: "From vendor draft to approved terms in three steps",
    how: [
      { title: "Add the agreement", text: "Upload the vendor’s draft, or the whole folder." },
      { title: "Check it against your rules", text: "Each clause is compared with the standards your team sets." },
      { title: "Accept the edits", text: "Keep the changes you want and send back the redline." },
    ],
    faq: [
      REAL_RECORDS,
      { q: "Does Whitlock confirm that a contract complies with HIPAA?", a: "No. It checks the contract against the standards that your team sets. A lawyer should confirm compliance." },
      SCANS,
    ],
    learn: ["redlining-and-matter-email", "document-review-matrix", "nda-review"],
  },

  "financial-services": {
    title: "AI for financial services lawyers · Whitlock",
    description: "Whitlock helps financial services lawyers find loan limits, review consent terms and follow new federal rules.",
    h1: "Find the limits and consents in every loan agreement",
    lede: "Ask one question and read the answer for each loan, with the exact sentence behind it.",
    doesTitle: "Every loan, side by side",
    does: [
      { clip: "debt", title: "How much more can each borrower take on?", text: "Whitlock finds the limit in every agreement and shows them together. Select one to read the definition it depends on." },
      { clip: "consent", title: "Which loans need consent before a sale?", text: "Each agreement is marked as consent needed, not needed or unclear. The clause that decides it is one click away." },
      { clip: "rule-finance", title: "New banking rules, matched to your contracts", text: "Pick a topic such as bank lending. Whitlock checks the Federal Register each day and lists the contracts a new rule may affect." },
    ],
    steps: "From loan agreements to answers in three steps",
    how: [
      { title: "Add the agreements", text: "Upload the loan, security and guarantee documents." },
      { title: "Ask in plain English", text: "Write the question as you would to a colleague." },
      { title: "Read the clause", text: "Open the exact sentence behind each answer." },
    ],
    faq: [
      { q: "Can Whitlock calculate whether a borrower meets a limit?", a: "No. It finds the limit and the wording around it. Your team should run the calculation." },
      { q: "Can it search public company filings?", a: "Yes. Whitlock can search SEC filings and cite the ones it uses." },
      PRIVATE,
    ],
    learn: ["matter-intelligence", "change-of-control-review", "diligence-issues-lists"],
  },

  technology: {
    title: "AI for technology lawyers · Whitlock",
    description: "Whitlock helps technology lawyers compare data and AI terms, review customer contracts and prepare for due diligence.",
    h1: "Know what every customer contract says about data and AI",
    lede: "Whitlock reads your signed agreements and answers the same questions for each one, with the quote.",
    doesTitle: "Every customer contract, answered",
    does: [
      { clip: "training", title: "Whose data can you train on?", text: "Ask once and get a yes or no for every customer, with the clause that says so. The contracts that say nothing are marked too." },
      { clip: "redline-customer", title: "Customer drafts, checked against your playbook", text: "Whitlock finds the clauses that break your rules and writes your position into Word as tracked changes." },
      { clip: "risk", title: "Ready before the buyer asks", text: "Run diligence on your own contracts first. Whitlock lists the problems by risk, so you can fix them before a deal begins." },
    ],
    steps: "From customer agreements to one table in three steps",
    how: [
      { title: "Add the agreements", text: "Upload your client’s signed contracts in one go." },
      { title: "Ask your questions", text: "Data use, AI training, liability caps: write what you need to know." },
      { title: "Check the table", text: "Open the quote behind any answer, then download it for Excel." },
    ],
    faq: [
      { q: "Is our content used to train AI models?", a: "No. The content that you add to Whitlock is not used to train AI models." },
      { q: "Can we export the results?", a: "Yes. You can download any review table as an Excel or CSV file." },
      { q: "Can we use our own standard terms?", a: "Yes. Add your standard positions, and Whitlock checks each contract against them." },
    ],
    learn: ["document-review-matrix", "nda-review", "diligence-issues-lists"],
  },

  manufacturing: {
    title: "AI for manufacturing lawyers · Whitlock",
    description: "Whitlock helps manufacturing lawyers compare supplier prices, correct supply agreements and track renewal dates.",
    h1: "Fix one-sided supply agreements before you sign",
    lede: "Whitlock checks price, delivery and ownership terms against your playbook and writes the edits in Word.",
    doesTitle: "Every supplier, on your terms",
    does: [
      { clip: "price", title: "Which suppliers can raise their prices?", text: "Ask once and see the answer for every supply agreement, with the clause that allows it. You know your exposure before the notice arrives." },
      { clip: "redline-supply", title: "Your position, written into their draft", text: "Whitlock finds the price and tooling terms that break your playbook and rewrites them. Each edit is a tracked change you can accept or reject." },
      { clip: "reminder-supply", title: "A reminder before each renewal", text: "Whitlock takes the renewal date from each contract you track. Your team is reminded 90, 30 and 7 days before the last day to give notice." },
    ],
    steps: "From supplier draft to approved terms in three steps",
    how: [
      { title: "Add the agreement", text: "Upload the supplier’s draft." },
      { title: "Check it against your rules", text: "Each clause is compared with the terms you accept." },
      { title: "Accept the edits", text: "Keep the changes you want and send back the redline." },
    ],
    faq: [
      { q: "Can Whitlock review for the buyer or the supplier?", a: "Yes. You set the standards for each side, and Whitlock checks the contract against them." },
      { q: "Can we compare many suppliers at once?", a: "Yes. A review table answers the same questions for every supplier contract." },
      PRIVATE,
    ],
    learn: ["redlining-and-matter-email", "document-review-matrix", "purchase-agreement-review"],
  },

  retail: {
    title: "AI for retail and consumer goods lawyers · Whitlock",
    description: "Whitlock helps retail lawyers track store lease dates, compare percentage rent and summarize new leases.",
    h1: "Track every store lease and the last day to renew",
    lede: "Whitlock finds the rent, notice and end dates in each lease, shows the clause and reminds you in time.",
    doesTitle: "Every store, in one place",
    does: [
      { clip: "reminder-store", title: "The last day to renew, before it passes", text: "Whitlock finds the notice date in each store lease and reminds your team in time to decide. The option clause is one click away." },
      { clip: "sales", title: "Which stores pay rent on sales?", text: "Ask once and see the percentage and the threshold for every store, with the clause beside it." },
      { clip: "abstract", title: "A new lease, on one page", text: "Rent, options, repairs and unusual clauses, each linked to its clause. If something is missing from the lease, the abstract says so." },
    ],
    steps: "From store leases to key dates in three steps",
    how: [
      { title: "Add the store leases", text: "Upload each one with its amendments." },
      { title: "Check the dates", text: "Read the clause behind each notice and end date." },
      { title: "Turn on reminders", text: "Your team is told 90, 30 and 7 days before each date." },
    ],
    faq: [
      { q: "When are reminders sent?", a: "90, 30 and 7 days before each date." },
      { q: "Can we rely on the dates it finds?", a: "Confirm each one against the lease first. Every date shows the wording that it came from." },
      PRIVATE,
    ],
    learn: ["lease-abstracts", "document-review-matrix", "employment-agreement-review"],
  },
};

export const INDUSTRIES_OVERVIEW: Brief = {
  title: "AI for lawyers by industry · Whitlock",
  description: "See what Whitlock does for energy, healthcare, financial services, technology, manufacturing and retail lawyers.",
  h1: "See Whitlock at work on your industry’s contracts",
  lede: "Choose your industry to see the contracts Whitlock reads and the answers it finds, with the clause behind each one.",
  steps: "From contracts to checked findings in three steps",
  how: [
    { title: "Add your contracts", text: "Upload one agreement or the whole folder." },
    { title: "Ask your questions", text: "Write them once and get an answer for every contract." },
    { title: "Check the clause", text: "Open the exact words behind each answer." },
  ],
  faq: [
    { q: "What if our industry is not listed?", a: "Whitlock works with contracts from any industry. You write the questions and the standards that it uses." },
    { q: "Does each industry cost extra?", a: "No. The same features are included in every plan." },
    PRIVATE,
  ],
};
