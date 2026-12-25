import type { IndustrySlug } from "@/lib/industries";
import type { PlatformSlug } from "@/lib/platform";
import type { AreaSlug } from "@/lib/practice-areas";
import type { UseSlug } from "@/lib/use-cases";
import type { StepIcon } from "./icons";

/** One screen of the app. `alt` says what is on it. */
export type Step = { icon: StepIcon; label: string; alt: string };

const step = (icon: StepIcon, label: string, alt: string): Step => ({ icon, label, alt });

/** A contract checked against a playbook, from the original to the file with tracked changes. */
const contract = (name: string, fixes: string): Step[] => [
  step("FileText", "Open the contract", `The ${name} open in Whitlock.`),
  step("ListChecks", "See what to change", `Whitlock’s review of the ${name}. ${fixes}`),
  step("FilePen", "Get tracked changes", `The ${name} saved as a Word file, with each suggested edit as a tracked change.`),
];

/** A review table, from the files to the quote behind one answer. */
const table = (files: string, answers: string, quote: string): Step[] => [
  step("FolderOpen", "Add the files", files),
  step("Table2", "Compare the answers", answers),
  step("Quote", "Check the quote", quote),
];

/** Screens from the app itself, with made-up files. Each name is also the name of its pictures in public/demo. */
export const DEMOS = {
  search: [
    step("MessageSquareText", "Ask a question", "A new thread in Whitlock that asks which contracts the client can end early, and on how much notice."),
    step("Sparkles", "Get the answer", "The answer lists five contracts with their notice periods. Each line has a numbered source."),
    step("FileSearch", "Check the source", "The services agreement open beside the answer, with the sentence on ending early highlighted."),
  ],
  tables: table("Six vendor contracts in a Vault.", "A review table that shows the renewal terms and liability cap of each contract.", "The answer “No cap” for one contract, with the quote it comes from."),
  consent: table("Five contracts from a data room.", "A review table that shows which contracts need consent to a sale.", "The answer “Needed” for the Merrow supply contract, with the quote it comes from."),
  leases: table("Five leases in a Vault.", "A review table that shows the notice date, end date and rent of each lease.", "The notice date for 88 Mill Road, with the quote it comes from."),
  drafting: [
    step("MessageSquareText", "Describe the document", "A request to draft an opposition to a motion for summary judgment from the case file."),
    step("FilePen", "Review the draft", "The draft open in the editor, with a source for each fact."),
    step("Landmark", "Format for court", "The court format screen, with standard court paper and California pleading paper."),
  ],
  workflows: [
    step("Workflow", "Pick a workflow", "The gallery of ready-made workflows."),
    step("FileText", "Choose the file", "The NDA review workflow, with its two steps and the file to run it on."),
    step("ListChecks", "Get the result", "The finished NDA review, with the key terms, the risks and a suggested edit for each."),
  ],
  word: [
    step("FileText", "Open the contract", "A supply agreement with the Whitlock pane for Word beside it, set to the firm’s supplier playbook."),
    step("ListChecks", "Check the playbook", "Two clauses fail the playbook. Each has a reason and new wording."),
    step("FilePen", "Apply the edits", "The edits in the agreement as tracked changes."),
  ],
  email: [
    step("Mail", "Open the email", "An email with two attachments, and the Whitlock pane for Outlook beside it."),
    step("FolderOpen", "Save it to the matter", "The email and both attachments saved to a Vault."),
  ],
  chronology: [
    step("Files", "Add the records", "Seven sample medical records in a Vault."),
    step("CalendarDays", "Read the chronology", "A chronology of the visits, with the provider, the amount billed and the source of each."),
    step("FileSearch", "Check the source", "The MRI report, with the finding highlighted."),
  ],
  specials: [
    step("CopyMinus", "Find duplicates", "Whitlock points out that a $420 bill is listed twice."),
    step("Coins", "Confirm the total", "The bills by provider, with the duplicate left out and a total of $6,750."),
  ],
  demand: [
    step("FolderOpen", "Open the case", "An injury case, with its facts, policy limit and chronology."),
    step("FilePen", "Review each section", "The demand letter in five sections. Two are approved."),
    step("FileSearch", "Check the source", "The deposition open beside the letter, with the testimony highlighted."),
  ],
  dates: [
    step("FileText", "Read the leases", "The notice and end dates found in each lease, with the words they come from."),
    step("AlarmClock", "See what is next", "Key dates from every Vault, in order, with the days left for each."),
  ],
  accident: [
    step("FileText", "Choose the report", "The accident report workflow, with a police report picked."),
    step("Scale", "See what helps", "The facts that help the client, the facts that hurt, and the next steps."),
  ],
  deposition: [
    step("FileText", "Choose the transcript", "The deposition summary workflow, with a transcript picked."),
    step("ListChecks", "Read the summary", "The testimony by topic, the key admissions, an unclear answer and the next step."),
  ],
  discovery: [
    step("FileText", "Choose the requests", "The discovery workflow, with a set of interrogatories picked."),
    step("FilePen", "Review the responses", "A list of the requests and draft responses, with a mark where a detail must be confirmed."),
  ],
  abstract: [
    step("FileText", "Choose the lease", "The lease abstract workflow, with a lease picked."),
    step("ClipboardList", "Read the abstract", "The parties, term, rent, renewal, repairs and early exit on one page."),
  ],
  diligence: [
    step("FolderOpen", "Choose the data room", "The due diligence workflow, with a data room picked."),
    step("CircleAlert", "See the issues", "A list of issues by contract, with the risk and a suggested action for each."),
  ],
  timeline: [
    step("Files", "Add the case file", "Seven files in a case Vault."),
    step("CalendarClock", "Follow the events", "The events of the case on a timeline, with the people and the source of each."),
    step("FileSearch", "Check the source", "An email from the case file, with the sentence highlighted."),
  ],
  events: [
    step("Files", "Add the case file", "Seven files in a case Vault."),
    step("CircleAlert", "See what conflicts", "The events in date order. One is marked because two sources give different times."),
  ],
  nda: contract("mutual NDA", "Three clauses need a change."),
  purchase: contract("purchase agreement", "Three terms are weak for the buyer."),
  employment: contract("employment agreement", "Three terms to raise with the employer."),
  severance: contract("severance offer", "Three terms to raise with the employer."),
  knew: [
    step("Search", "Ask who knew", "A question about when the company learned that the brakes were worn."),
    step("CalendarDays", "See the first date", "The answer gives the date, with the two documents that show it."),
  ],
  cites: [
    step("Gavel", "Open the brief", "A brief with the option to check its citations."),
    step("BookCheck", "Check each case", "Three citations. Two are found and support the sentence. One is not found."),
  ],
  closing: [
    step("FileText", "Open the agreement", "A purchase agreement open in Whitlock."),
    step("SquareCheckBig", "Follow the checklist", "A closing checklist from the agreement, with who is responsible and the status of each item."),
  ],
  build: [
    step("MessageSquareText", "Describe the task", "A new workflow, described in plain English."),
    step("Layers", "Review the steps", "The two steps that Whitlock suggests, open to edits."),
  ],
  records: [
    step("ScanText", "See what is missing", "Two sets of records that the file refers to but does not contain."),
    step("Send", "Request the records", "A request for the missing records from both providers."),
  ],
  energy: table("Five solar land leases in a Vault.", "A review table that shows the removal bond, rent and end date of each land lease.", "The date a removal bond is due for Hollis Ranch, with the quote it comes from."),
  healthcare: contract("business associate agreement", "Three clauses need a change."),
  finance: [
    step("MessageSquareText", "Ask a question", "A new thread in Whitlock that asks which loan agreements limit new debt, and what the limit is."),
    step("Sparkles", "Get the answer", "The answer lists the limit in three loan agreements. Each line has a numbered source."),
    step("FileSearch", "Check the source", "The Ashford Bank loan agreement open beside the answer, with the limit on debt highlighted."),
  ],
  technology: table("Five customer agreements in a Vault.", "A review table that shows whether each customer allows its data to train AI models, and the liability cap.", "The answer “Allowed” for one customer, with the quote it comes from."),
  manufacturing: contract("parts supply agreement", "Three clauses need a change."),
  retail: [
    step("FolderOpen", "Add the store leases", "Four store leases in a Vault."),
    step("FileText", "Read the dates", "The notice and end dates found in each lease, with the words they come from."),
    step("AlarmClock", "See what is next", "Key dates for every store, in order, with the days left for each."),
  ],
} satisfies Record<string, Step[]>;

export type DemoName = keyof typeof DEMOS;

/** The demo at the top of each page. */
export const PAGE_DEMO: Record<PlatformSlug | AreaSlug | UseSlug | IndustrySlug, DemoName> = {
  "matter-intelligence": "search",
  "document-review-matrix": "tables",
  "work-product-drafting": "drafting",
  "practice-workflows": "workflows",
  "redlining-and-matter-email": "word",
  "medical-chronologies": "chronology",
  "medical-specials": "specials",
  "settlement-demands": "demand",

  "personal-injury": "accident",
  litigation: "timeline",
  corporate: "consent",
  "real-estate": "leases",
  employment: "employment",

  "nda-review": "nda",
  "purchase-agreement-review": "purchase",
  "change-of-control-review": "consent",
  "diligence-issues-lists": "diligence",
  "deposition-digests": "deposition",
  "case-chronologies": "events",
  "discovery-responses": "discovery",
  "lease-abstracts": "abstract",
  "employment-agreement-review": "employment",
  "severance-review": "severance",

  energy: "energy",
  healthcare: "healthcare",
  "financial-services": "finance",
  technology: "technology",
  manufacturing: "manufacturing",
  retail: "retail",
};
