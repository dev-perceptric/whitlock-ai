import type { IndustrySlug } from "@/lib/industries";
import type { PlatformSlug } from "@/lib/platform";
import type { UseSlug } from "@/lib/use-cases";
import { PRIVATE, type Brief } from "./brief";
import { NO_REAL_RECORDS, REAL_RECORDS, SCANS } from "./pages";

/** `learn` is the row of three links at the end of the page. */
type IndustryBrief = Brief & { learn: [PlatformSlug | UseSlug, PlatformSlug | UseSlug, PlatformSlug | UseSlug] };

export const INDUSTRY_CONTENT: Record<IndustrySlug, IndustryBrief> = {
  energy: {
    title: "AI for energy lawyers · Whitlock",
    description: "Whitlock helps energy lawyers compare land leases, follow new federal rules and keep track of notice dates.",
    h1: "AI for energy lawyers",
    lede: "Whitlock compares land leases, follows new federal rules and reminds your team of key dates.",
    does: [
      { clip: "land", title: "Compare land leases", text: "See the rent, term and removal duties of every site in one table." },
      { clip: "rule-energy", title: "Follow new federal rules", text: "Choose a topic to see new rules each day and the contracts they may affect." },
      { clip: "reminder", title: "Track notice dates", text: "Your team is reminded before the key dates in the contracts you track." },
    ],
    outcome: "table",
    how: [
      { title: "Add the leases", text: "Upload the agreements for each site." },
      { title: "Whitlock reads them", text: "Rent, dates and duties are pulled out." },
      { title: "Review the table", text: "Check each answer against its quote." },
    ],
    faq: [
      { q: "Which contracts can Whitlock review?", a: "Any contract in PDF or Word, such as land leases, power purchase agreements and construction contracts." },
      { q: "Can we choose which terms to compare?", a: "Yes. You write the questions, and Whitlock answers each one for every contract." },
      PRIVATE,
    ],
    photo: "turbines",
    learn: ["document-review-matrix", "lease-abstracts", "change-of-control-review"],
  },

  healthcare: {
    title: "AI for healthcare lawyers · Whitlock",
    description: "Whitlock helps healthcare lawyers compare privacy agreements, correct vendor contracts and follow new federal rules.",
    h1: "AI for healthcare lawyers",
    lede: "Whitlock reviews vendor privacy agreements against your standards and suggests the changes.",
    care: NO_REAL_RECORDS,
    does: [
      { clip: "breach", title: "Compare privacy agreements", text: "See how long each vendor has to report a data breach." },
      { clip: "redline", title: "Correct vendor contracts", text: "Get suggested wording as tracked changes in Word." },
      { clip: "rule-health", title: "Follow new federal rules", text: "Choose a topic to see new rules each day and the contracts they may affect." },
    ],
    outcome: "redline",
    how: [
      { title: "Add the agreement", text: "Upload the vendor’s draft." },
      { title: "Whitlock checks it", text: "Each clause is compared with your standards." },
      { title: "Approve the changes", text: "Accept or reject each suggested edit." },
    ],
    faq: [
      REAL_RECORDS,
      { q: "Does Whitlock confirm that a contract complies with HIPAA?", a: "No. It checks the contract against the standards that your team sets. A lawyer should confirm compliance." },
      SCANS,
    ],
    photo: "clinic",
    learn: ["redlining-and-matter-email", "document-review-matrix", "nda-review"],
  },

  "financial-services": {
    title: "AI for financial services lawyers · Whitlock",
    description: "Whitlock helps financial services lawyers find loan limits, review consent terms and follow new federal rules.",
    h1: "AI for financial services lawyers",
    lede: "Whitlock finds the limits, consents and default terms across your client’s loan agreements.",
    does: [
      { clip: "debt", title: "Find the limits in each loan", text: "Ask one question and see the answer for every loan agreement." },
      { clip: "consent", title: "Review consent terms", text: "See which contracts need consent before a sale or a change of control." },
      { clip: "rule-finance", title: "Follow new federal rules", text: "Choose a topic to see new rules each day and the contracts they may affect." },
    ],
    outcome: "answer",
    how: [
      { title: "Add the agreements", text: "Upload the loan and security documents." },
      { title: "Ask a question", text: "Write it as you would to a colleague." },
      { title: "Check the source", text: "Open the exact sentence behind each point." },
    ],
    faq: [
      { q: "Can Whitlock calculate whether a borrower meets a limit?", a: "No. It finds the limit and the wording around it. Your team should run the calculation." },
      { q: "Can it search public company filings?", a: "Yes. Whitlock can search SEC filings and cite the ones it uses." },
      PRIVATE,
    ],
    photo: "towers",
    learn: ["matter-intelligence", "change-of-control-review", "diligence-issues-lists"],
  },

  technology: {
    title: "AI for technology lawyers · Whitlock",
    description: "Whitlock helps technology lawyers compare data and AI terms, review customer contracts and prepare for due diligence.",
    h1: "AI for technology lawyers",
    lede: "Whitlock shows what each customer agreement says about data use, AI training and liability.",
    does: [
      { clip: "training", title: "Compare data and AI terms", text: "See which customers allow their data to be used to train AI models." },
      { clip: "redline", title: "Review customer contracts", text: "Get suggested wording as tracked changes in Word." },
      { clip: "risk", title: "Prepare for due diligence", text: "Find the issues in a set of contracts, ranked by risk." },
    ],
    outcome: "table",
    how: [
      { title: "Add the agreements", text: "Upload your client’s signed contracts." },
      { title: "Whitlock reads them", text: "Each question is answered for every contract." },
      { title: "Review the table", text: "Check each answer against its quote." },
    ],
    faq: [
      { q: "Is our content used to train AI models?", a: "No. The content that you add to Whitlock is not used to train AI models." },
      { q: "Can we export the results?", a: "Yes. You can download any review table as an Excel or CSV file." },
      { q: "Can we use our own standard terms?", a: "Yes. Add your standard positions, and Whitlock checks each contract against them." },
    ],
    photo: "developers",
    learn: ["document-review-matrix", "nda-review", "diligence-issues-lists"],
  },

  manufacturing: {
    title: "AI for manufacturing lawyers · Whitlock",
    description: "Whitlock helps manufacturing lawyers compare supplier prices, correct supply agreements and track renewal dates.",
    h1: "AI for manufacturing lawyers",
    lede: "Whitlock reviews supply agreements for price, delivery and ownership terms, then suggests the changes.",
    does: [
      { clip: "price", title: "Compare supplier terms", text: "See which suppliers can raise their prices, and when." },
      { clip: "redline", title: "Correct supply agreements", text: "Get suggested wording as tracked changes in Word." },
      { clip: "reminder", title: "Track renewal dates", text: "Your team is reminded before the key dates in the contracts you track." },
    ],
    outcome: "redline",
    how: [
      { title: "Add the agreement", text: "Upload the supplier’s draft." },
      { title: "Whitlock checks it", text: "Each clause is compared with your standards." },
      { title: "Approve the changes", text: "Accept or reject each suggested edit." },
    ],
    faq: [
      { q: "Can Whitlock review for the buyer or the supplier?", a: "Yes. You set the standards for each side, and Whitlock checks the contract against them." },
      { q: "Can we compare many suppliers at once?", a: "Yes. A review table answers the same questions for every supplier contract." },
      PRIVATE,
    ],
    photo: "plant",
    learn: ["redlining-and-matter-email", "document-review-matrix", "purchase-agreement-review"],
  },

  retail: {
    title: "AI for retail and consumer goods lawyers · Whitlock",
    description: "Whitlock helps retail lawyers track store lease dates, compare percentage rent and summarize new leases.",
    h1: "AI for retail and consumer goods lawyers",
    lede: "Whitlock finds the notice and end dates in every store lease and reminds your team before each one.",
    does: [
      { clip: "reminder", title: "Track every store lease", text: "Your team is reminded before the last day to give notice." },
      { clip: "sales", title: "Compare percentage rent", text: "See which stores pay rent on sales, and above what amount." },
      { clip: "abstract", title: "Summarize a new lease", text: "See rent, options, repairs and unusual clauses on one page." },
    ],
    outcome: "list",
    how: [
      { title: "Add the store leases", text: "Upload each lease with its amendments." },
      { title: "Whitlock reads them", text: "Notice and end dates are pulled out." },
      { title: "Review the dates", text: "Check each date against the lease." },
    ],
    faq: [
      { q: "When are reminders sent?", a: "90, 30 and 7 days before each date." },
      { q: "Can we rely on the dates it finds?", a: "Confirm each one against the lease first. Every date shows the wording that it came from." },
      PRIVATE,
    ],
    photo: "store",
    learn: ["lease-abstracts", "document-review-matrix", "employment-agreement-review"],
  },
};

export const INDUSTRIES_OVERVIEW: Brief = {
  title: "AI for lawyers by industry · Whitlock",
  description: "See what Whitlock does for energy, healthcare, financial services, technology, manufacturing and retail lawyers.",
  h1: "Built for the industries you advise",
  lede: "Choose an industry to see how Whitlock reads its contracts.",
  outcome: "list",
  how: [
    { title: "Add your documents", text: "Upload the contracts for the matter." },
    { title: "Choose a task", text: "Ask a question, compare terms or check a draft." },
    { title: "Review the result", text: "Check each finding against its source." },
  ],
  faq: [
    { q: "What if our industry is not listed?", a: "Whitlock works with contracts from any industry. You write the questions and the standards that it uses." },
    { q: "Does each industry cost extra?", a: "No. The same features are included in every plan." },
    PRIVATE,
  ],
  photo: "lookout",
};
