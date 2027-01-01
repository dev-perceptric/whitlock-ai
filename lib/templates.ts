// Starter workflows added to every new firm. Firms can edit or delete them.
// In a step prompt, {{previous}} is the output of the step before, and {{name}} is the
// input called "name". A workflow with no inputs asks for one file or pasted text,
// called {{input}}.

export type WorkflowStep = { title: string; prompt: string };

export const PRACTICE_AREAS = ["General", "Corporate", "Litigation", "Real estate", "Employment", "Personal injury"] as const;
export type PracticeArea = (typeof PRACTICE_AREAS)[number];

export const INPUT_TYPES = ["file", "files", "vault", "text"] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export const INPUT_TYPE_LABEL: Record<InputType, string> = {
  file: "One file or pasted text",
  files: "Several files",
  vault: "A whole Vault",
  text: "A short text answer",
};

export type WorkflowInput = { key: string; label: string; type: InputType };

/** The input a workflow asks for when it lists none. */
export const DEFAULT_INPUTS: WorkflowInput[] = [{ key: "input", label: "Document", type: "file" }];

export type WorkflowTemplate = {
  name: string;
  description: string;
  practiceArea: PracticeArea;
  inputs: WorkflowInput[];
  steps: WorkflowStep[];
};

export const TEMPLATES: WorkflowTemplate[] = [
  {
    name: "NDA review",
    description: "Pull out the key terms of an NDA, then flag risky terms and suggest edits.",
    practiceArea: "Corporate",
    inputs: [],
    steps: [
      {
        title: "Key terms",
        prompt:
          "Read this NDA and list its key terms: parties, effective date, term and survival, definition of confidential information, exclusions, permitted disclosures, return or destruction, remedies, non-solicit (if any), and governing law. Give the section number for each item. Write \"Not stated\" when a term is missing.\n\nNDA:\n{{input}}",
      },
      {
        title: "Risks and suggested edits",
        prompt:
          "You are reviewing this NDA for the receiving party. Using the key terms and the full text below, list terms that are unusual, one-sided, or risky. For each one give: the section, the risk (High, Medium, or Low), why it matters, and suggested replacement wording.\n\nKey terms:\n{{previous}}\n\nFull NDA:\n{{input}}",
      },
    ],
  },
  {
    name: "Deposition summary",
    description: "Summarize a deposition transcript by topic, then list key admissions and follow-ups.",
    practiceArea: "Litigation",
    inputs: [],
    steps: [
      {
        title: "Summary by topic",
        prompt:
          "Summarize this deposition transcript by topic. For each topic, write a short summary of the testimony with page:line references where the transcript shows them. Keep the witness's own words for important answers.\n\nTranscript:\n{{input}}",
      },
      {
        title: "Admissions and follow-ups",
        prompt:
          "Based on the summary and the transcript below, list: (1) key admissions, (2) inconsistent or evasive answers, and (3) follow-up questions or documents to request. Include page:line references where available.\n\nSummary:\n{{previous}}\n\nTranscript:\n{{input}}",
      },
    ],
  },
  {
    name: "Lease abstract",
    description: "Turn a commercial lease into a one-page abstract of the key terms.",
    practiceArea: "Real estate",
    inputs: [],
    steps: [
      {
        title: "Lease abstract",
        prompt:
          "Create a lease abstract as a table with two columns (Term, Details) for: landlord, tenant, premises, commencement date, expiration date, base rent and increases, security deposit, renewal options, termination rights, permitted use, assignment and subletting, maintenance and repairs, insurance, and any unusual clauses. Give the section number for each item. Write \"Not stated\" when missing.\n\nLease:\n{{input}}",
      },
    ],
  },
  {
    name: "Medical timeline and demand letter",
    description: "For personal injury files: build a treatment timeline from medical records, then draft a demand letter.",
    practiceArea: "Personal injury",
    inputs: [],
    steps: [
      {
        title: "Medical timeline",
        prompt:
          "From these medical records, build a timeline of treatment in date order. For each visit give: date, provider, complaint, diagnosis, treatment, and the page it came from. After the timeline, list any gaps in treatment longer than 30 days and any mention of earlier injuries or conditions.\n\nRecords:\n{{input}}",
      },
      {
        title: "Demand letter draft",
        prompt:
          "Using this medical timeline, draft a demand letter to the insurance adjuster. Include: a short description of the incident (use [brackets] for facts not in the records), injuries and treatment in date order, current condition, and a placeholder for the damages total. Keep a professional tone. Mark every fact you could not confirm from the timeline with [VERIFY].\n\nTimeline:\n{{previous}}",
      },
    ],
  },
  {
    name: "Purchase agreement summary",
    description: "Summarize a stock or asset purchase agreement, then list the points a buyer should push back on.",
    practiceArea: "Corporate",
    inputs: [],
    steps: [
      {
        title: "Deal summary",
        prompt:
          "Summarize this purchase agreement as a table with two columns (Term, Details) for: parties, deal type (stock or asset), purchase price and how it is paid, adjustments, escrow or holdback, closing conditions, key seller representations, indemnification cap, basket and survival, non-compete, termination rights, and governing law. Give the section number for each item. Write \"Not stated\" when missing.\n\nAgreement:\n{{input}}",
      },
      {
        title: "Buyer issues list",
        prompt:
          "Acting for the buyer, list the terms in this agreement that are weak for the buyer. For each give the section, why it matters, and a suggested change. Put the most important items first.\n\nSummary:\n{{previous}}\n\nAgreement:\n{{input}}",
      },
    ],
  },
  {
    name: "Change of control check",
    description: "Check every contract in a Vault for change of control, assignment and consent terms.",
    practiceArea: "Corporate",
    inputs: [{ key: "contracts", label: "Contracts", type: "vault" }],
    steps: [
      {
        title: "Clause search",
        prompt:
          "For each contract below, find any clause about change of control, assignment, or consent to a merger or sale. Quote the clause and give its section. Write \"None found\" when a contract has none.\n\nContracts:\n{{contracts}}",
      },
      {
        title: "Consent table",
        prompt:
          "Turn these findings into a table with columns: Contract, Trigger (what counts as a change of control), Consent needed (Yes / No / Unclear), Notice period, Effect if no consent (termination, default, fee), and Section. Then list the contracts that need consent before closing.\n\nFindings:\n{{previous}}",
      },
    ],
  },
  {
    name: "Credit agreement review",
    description: "Set out the terms of a loan, then list the issues for the borrower or the lender.",
    practiceArea: "Corporate",
    inputs: [
      { key: "agreement", label: "Credit agreement", type: "file" },
      { key: "client", label: "Our client (borrower or lender)", type: "text" },
    ],
    steps: [
      {
        title: "Key terms",
        prompt:
          "Read this credit agreement and make a table with columns: Term, What it says, Section. Cover: parties and their roles, each facility and its amount, purpose, conditions to borrowing, interest, margin and default interest, fees, repayment and maturity, prepayment and prepayment fees, security, guarantees, financial covenants and how often they are tested, cure rights, events of default and grace periods, change of control, transfers by lenders, and governing law. Write \"Not stated\" when a term is missing.\n\nCredit agreement:\n{{agreement}}",
      },
      {
        title: "Issues for our client",
        prompt:
          "You are reviewing this credit agreement for: {{client}}\n\nUsing the terms and the full text below, list the issues for our client. Look closely at: covenant headroom and missing cure rights, adjustments to EBITDA, low default thresholds and short grace periods, cross-default, defaults that turn on the lender’s opinion, gaps in the security or guarantees, what happens when a reference rate ends, uncapped fees, limits on using the loan, transfers to competitors or distressed-debt funds, and release of security after repayment. Also list drafting errors that affect our client: defined terms used differently, wrong cross-references, wrong party names, and missing schedules.\n\nFor each issue give: the section, the risk (Critical, High, Medium or Low), what the agreement says, why it matters to our client, and suggested replacement wording. Quote the words you rely on. Leave out terms that only hurt another party. Put the most serious issues first, and end with one line giving the overall risk and the reason for it. Mark points of law to check with [VERIFY].\n\nTerms:\n{{previous}}\n\nCredit agreement:\n{{agreement}}",
      },
    ],
  },
  {
    name: "Guarantee review",
    description: "Set out what a guarantee covers, then list the issues for the guarantor or the party holding it.",
    practiceArea: "Corporate",
    inputs: [
      { key: "guarantee", label: "Guarantee", type: "file" },
      { key: "client", label: "Our client (guarantor or holder)", type: "text" },
    ],
    steps: [
      {
        title: "Key terms",
        prompt:
          "Read this guarantee and make a table with columns: Term, What it says, Section. Cover: parties, the obligations guaranteed, whether liability is primary or secondary, any separate indemnity, the cap and time limit, whether it continues after changes to the main contract, how demand is made and when payment is due, defenses waived, reinstatement, subordination, covenants, release, costs and taxes, transfer, and governing law. Write \"Not stated\" when a term is missing.\n\nGuarantee:\n{{guarantee}}",
      },
      {
        title: "Issues for our client",
        prompt:
          "You are reviewing this guarantee for: {{client}}\n\nUsing the terms and the full text below, list the issues for our client. Look closely at: liability with no cap or end date, an indemnity that goes further than the debt, cover for future or changed obligations without consent, waiver of defenses, payment on demand with little proof, limits on recovering from the main debtor, a missing release once the debt is paid, and gaps that would let a claim fail. Also list drafting errors that affect our client: defined terms used differently, wrong cross-references, wrong party names, and missing schedules.\n\nFor each issue give: the section, the risk (Critical, High, Medium or Low), what the agreement says, why it matters to our client, and suggested replacement wording. Quote the words you rely on. Leave out terms that only hurt another party. Put the most serious issues first, and end with one line giving the overall risk and the reason for it. Mark points of law to check with [VERIFY].\n\nTerms:\n{{previous}}\n\nGuarantee:\n{{guarantee}}",
      },
    ],
  },
  {
    name: "Shareholder agreement review",
    description: "Set out who controls the company and how, then list the issues for a majority or minority holder.",
    practiceArea: "Corporate",
    inputs: [
      { key: "agreement", label: "Shareholder agreement", type: "file" },
      { key: "client", label: "Our client (majority or minority)", type: "text" },
    ],
    steps: [
      {
        title: "Key terms",
        prompt:
          "Read this shareholder agreement and make a table with columns: Term, What it says, Section. Cover: shareholders and what each owns, share classes and their rights, board seats and voting, matters that need special approval, rights to buy new shares, limits on transfer, first refusal, drag-along and tag-along rights, protection from dilution, dividends, exit and how proceeds are shared, deadlock, non-compete, information rights, dealings with related parties, and governing law. Write \"Not stated\" when a term is missing.\n\nShareholder agreement:\n{{agreement}}",
      },
      {
        title: "Issues for our client",
        prompt:
          "You are reviewing this shareholder agreement for: {{client}}\n\nUsing the terms and the full text below, list the issues for our client. Look closely at: a low drag-along threshold or no minimum price, tag-along rights that can be avoided, missing or excessive veto rights, dilution without notice, share classes with hidden preferences, deadlock terms that favor one side, non-competes that last after exit, weak rights to information, and related-party dealings with no approval. Also list drafting errors that affect our client: defined terms used differently, wrong cross-references, wrong party names, and missing schedules.\n\nFor each issue give: the section, the risk (Critical, High, Medium or Low), what the agreement says, why it matters to our client, and suggested replacement wording. Quote the words you rely on. Leave out terms that only hurt another party. Put the most serious issues first, and end with one line giving the overall risk and the reason for it. Mark points of law to check with [VERIFY].\n\nTerms:\n{{previous}}\n\nShareholder agreement:\n{{agreement}}",
      },
    ],
  },
  {
    name: "Compare two agreements",
    description: "Compare two versions of an agreement, or two agreements, clause by clause.",
    practiceArea: "Corporate",
    inputs: [{ key: "agreements", label: "Two agreements", type: "files" }],
    steps: [
      {
        title: "Clause comparison",
        prompt:
          "Compare these agreements clause by clause. Make a table with columns: Topic, First agreement, Second agreement, Difference. Cover parties, term, payment, termination, liability, indemnity, confidentiality, IP, assignment, and governing law, plus any clause that appears in only one of them. Give section numbers.\n\n{{agreements}}",
      },
      {
        title: "What changed and why it matters",
        prompt:
          "Using this comparison, write a short memo: (1) the five most important differences, (2) which agreement is better for each side on each point, and (3) what to ask for in the next draft.\n\nComparison:\n{{previous}}",
      },
    ],
  },
  {
    name: "Due diligence issues list",
    description: "Read every file in a data room Vault and build a due diligence issues list.",
    practiceArea: "Corporate",
    inputs: [
      { key: "dataroom", label: "Data room", type: "vault" },
      { key: "focus", label: "What the client cares about most", type: "text" },
    ],
    steps: [
      {
        title: "Issues by document",
        prompt:
          "You are doing legal due diligence. The client cares most about: {{focus}}\n\nFor each document below, list any issues: unusual terms, missing consents, liabilities, disputes, expiring rights, or missing signatures. Quote the text and give the page.\n\nDocuments:\n{{dataroom}}",
      },
      {
        title: "Issues list",
        prompt:
          "Turn these findings into a due diligence issues list. Use a table with columns: #, Document, Issue, Risk (High / Medium / Low), Suggested action. Put High risk items first. End with a short list of documents that seem to be missing from the data room.\n\nFindings:\n{{previous}}",
      },
    ],
  },
  {
    name: "Chronology from documents",
    description: "Build a dated chronology of events from every file in a Vault.",
    practiceArea: "Litigation",
    inputs: [{ key: "documents", label: "Case documents", type: "vault" }],
    steps: [
      {
        title: "Events by document",
        prompt:
          "List every dated event in these documents. For each event give: date (YYYY-MM-DD when known), what happened, who was involved, and the document and page it comes from.\n\nDocuments:\n{{documents}}",
      },
      {
        title: "Chronology",
        prompt:
          "Merge these events into one chronology table in date order with columns: Date, Event, People, Source. Join duplicate events into one row and list all sources. After the table, list conflicts between documents (different dates or facts for the same event).\n\nEvents:\n{{previous}}",
      },
    ],
  },
  {
    name: "Discovery request responses",
    description: "Draft responses and objections to interrogatories or document requests.",
    practiceArea: "Litigation",
    inputs: [
      { key: "requests", label: "Discovery requests", type: "file" },
      { key: "facts", label: "Client facts and position", type: "text" },
    ],
    steps: [
      {
        title: "Request list",
        prompt:
          "List each numbered request in this discovery document. For each one give its number, the full text, and the type (interrogatory, request for production, or request for admission).\n\nRequests:\n{{requests}}",
      },
      {
        title: "Draft responses",
        prompt:
          "Draft a response to each request below. For each one, give any fitting objections (overbroad, unduly burdensome, vague, privileged, not relevant) with one line of reasoning, then a draft response based on the client facts. Mark any fact you need from the client with [CONFIRM].\n\nClient facts:\n{{facts}}\n\nRequests:\n{{previous}}",
      },
    ],
  },
  {
    name: "Complaint summary and deadlines",
    description: "Summarize a complaint, list each claim, and work out the response deadlines.",
    practiceArea: "Litigation",
    inputs: [{ key: "complaint", label: "Complaint", type: "file" }],
    steps: [
      {
        title: "Summary and claims",
        prompt:
          "Summarize this complaint: court, case number, parties, key facts alleged, and each cause of action with its elements and the paragraphs that support it. Note the relief asked for.\n\nComplaint:\n{{complaint}}",
      },
      {
        title: "Deadlines and first steps",
        prompt:
          "Based on this summary, list: (1) the likely deadline to answer or move to dismiss under the court's rules (say which rule, and mark it [VERIFY]), (2) possible defenses and motions for each claim, and (3) documents to collect from the client now.\n\nSummary:\n{{previous}}",
      },
    ],
  },
  {
    name: "Deposition outline",
    description: "Turn a witness's documents into a deposition outline built around your goals.",
    practiceArea: "Litigation",
    inputs: [
      { key: "documents", label: "Documents about the witness", type: "files" },
      { key: "goals", label: "What you need from this witness", type: "text" },
    ],
    steps: [
      {
        title: "Key facts and documents",
        prompt:
          "From these documents, list the facts this witness knows about or took part in. For each, quote the key text and give the document and page.\n\nOur goals: {{goals}}\n\nDocuments:\n{{documents}}",
      },
      {
        title: "Outline",
        prompt:
          "Write a deposition outline by topic. For each topic list short, one-fact questions in order, the exhibit to show, and the admission you want. Start with background and end with locking in the key admissions.\n\nGoals: {{goals}}\n\nFacts:\n{{previous}}",
      },
    ],
  },
  {
    name: "Lease renewal deadlines",
    description: "Find renewal, termination and notice dates in every lease in a Vault.",
    practiceArea: "Real estate",
    inputs: [{ key: "leases", label: "Leases", type: "vault" }],
    steps: [
      {
        title: "Dates by lease",
        prompt:
          "For each lease below, find: expiration date, renewal options (how many, how long, how to exercise), notice deadline to renew, early termination rights and their notice periods, and rent changes on renewal. Quote the clause and give the section.\n\nLeases:\n{{leases}}",
      },
      {
        title: "Deadline calendar",
        prompt:
          "Make a table sorted by the earliest action date with columns: Lease, Action, Deadline, Notice required, Section. Work out each notice deadline from the expiration date where the lease gives a notice period. Flag any deadline that is unclear with [VERIFY].\n\nFindings:\n{{previous}}",
      },
    ],
  },
  {
    name: "Estoppel certificate draft",
    description: "Draft a tenant estoppel certificate from the lease.",
    practiceArea: "Real estate",
    inputs: [
      { key: "lease", label: "Lease", type: "file" },
      { key: "details", label: "Current rent, deposit and any known defaults", type: "text" },
    ],
    steps: [
      {
        title: "Lease facts",
        prompt:
          "From this lease, list: parties, premises, commencement and expiration dates, amendments mentioned, base rent, security deposit, renewal and purchase options, and rights of first refusal. Give the section for each.\n\nLease:\n{{lease}}",
      },
      {
        title: "Estoppel certificate",
        prompt:
          "Draft a tenant estoppel certificate using these lease facts and current details. Include the standard statements: the lease is in full force, the list of lease documents, dates, rent paid through date, deposit, no defaults (unless listed), and options. Use [brackets] for anything not known.\n\nCurrent details: {{details}}\n\nLease facts:\n{{previous}}",
      },
    ],
  },
  {
    name: "Employment agreement check",
    description: "Pull the key terms from an employment agreement and flag terms that may not be enforceable.",
    practiceArea: "Employment",
    inputs: [
      { key: "agreement", label: "Employment agreement", type: "file" },
      { key: "state", label: "State or country where the employee works", type: "text" },
    ],
    steps: [
      {
        title: "Key terms",
        prompt:
          "List the key terms of this employment agreement: employee, employer, start date, title, pay and bonus, equity, at-will or fixed term, termination and notice, severance, non-compete, non-solicit, confidentiality, IP assignment, and dispute resolution. Give the section for each.\n\nAgreement:\n{{agreement}}",
      },
      {
        title: "Enforceability flags",
        prompt:
          "The employee works in: {{state}}. Using these key terms, flag terms that may be unenforceable or risky there (for example non-competes, broad IP assignment, waiver of overtime, arbitration terms). For each give the section, the concern, and a suggested fix. Mark points of law to check with [VERIFY].\n\nKey terms:\n{{previous}}",
      },
    ],
  },
  {
    name: "Severance agreement review",
    description: "Review a severance agreement for the employee and draft a short reply asking for changes.",
    practiceArea: "Employment",
    inputs: [{ key: "agreement", label: "Severance agreement", type: "file" }],
    steps: [
      {
        title: "Terms and red flags",
        prompt:
          "Summarize this severance agreement: payment and timing, benefits, release scope, carve-outs, review and revocation periods, non-disparagement, confidentiality, non-compete or non-solicit, and return of property. Then list red flags for the employee, with sections.\n\nAgreement:\n{{agreement}}",
      },
      {
        title: "Reply to employer",
        prompt:
          "Draft a short, polite email from the employee's lawyer to the employer asking for changes to the three to five most important red flags below. Keep it under 300 words.\n\nReview:\n{{previous}}",
      },
    ],
  },
  {
    name: "Handbook policy check",
    description: "Check an employee handbook against a question or a new rule.",
    practiceArea: "Employment",
    inputs: [
      { key: "handbook", label: "Employee handbook", type: "file" },
      { key: "question", label: "Rule or question to check", type: "text" },
    ],
    steps: [
      {
        title: "Relevant policies",
        prompt:
          "Find every part of this handbook that relates to: {{question}}\n\nQuote each part and give its section and page.\n\nHandbook:\n{{handbook}}",
      },
      {
        title: "Gaps and suggested wording",
        prompt:
          "Based on these policies, explain whether the handbook covers \"{{question}}\" well. List gaps or conflicts and suggest replacement wording for each. Mark points of law to check with [VERIFY].\n\nPolicies:\n{{previous}}",
      },
    ],
  },
  {
    name: "Medical bills summary",
    description: "Total up medical bills by provider and date for a damages claim.",
    practiceArea: "Personal injury",
    inputs: [{ key: "bills", label: "Medical bills", type: "files" }],
    steps: [
      {
        title: "Charges by bill",
        prompt:
          "List every charge in these medical bills with: date of service, provider, description or code, amount billed, amount paid, adjustments, and balance. Give the file and page for each.\n\nBills:\n{{bills}}",
      },
      {
        title: "Damages table",
        prompt:
          "Make a summary table by provider with columns: Provider, First visit, Last visit, Total billed, Total paid, Balance. Add a total row. Then list charges that look duplicated or unrelated to the injury.\n\nCharges:\n{{previous}}",
      },
    ],
  },
  {
    name: "Accident report summary",
    description: "Summarize a police or incident report and list the facts that help or hurt the claim.",
    practiceArea: "Personal injury",
    inputs: [{ key: "report", label: "Accident report", type: "file" }],
    steps: [
      {
        title: "Report summary",
        prompt:
          "Summarize this accident report: date, time, place, people and vehicles, witnesses, officer's narrative, citations, injuries noted, and conditions (weather, road, light). Give the page for each.\n\nReport:\n{{report}}",
      },
      {
        title: "Liability facts",
        prompt:
          "Using this summary, list the facts that support our client's claim, the facts that hurt it, and follow-up steps (witnesses to call, records to request, photos to get).\n\nSummary:\n{{previous}}",
      },
    ],
  },
  {
    name: "Client update email",
    description: "Turn a document and your notes into a clear update email to the client.",
    practiceArea: "General",
    inputs: [
      { key: "document", label: "Document to report on", type: "file" },
      { key: "notes", label: "Your notes for the client", type: "text" },
    ],
    steps: [
      {
        title: "Key points",
        prompt:
          "List the five to eight points from this document that the client most needs to know, in plain English, with the section or page for each.\n\nDocument:\n{{document}}",
      },
      {
        title: "Email draft",
        prompt:
          "Write a client update email using these key points and the lawyer's notes. Start with the bottom line, then the key points as short bullets, then next steps and any decisions the client must make. Keep it under 350 words and avoid legal jargon.\n\nNotes: {{notes}}\n\nKey points:\n{{previous}}",
      },
    ],
  },
];

// A {{name}} placeholder, with or without spaces inside. Matches "{{client_name}}" in "For {{client_name}}."; rejects "{client_name}".
// https://regex101.com/?regex=%5C%7B%5C%7B%5Cs*(%5B%5E%7B%7D%5Cs%5D%2B)%5Cs*%5C%7D%5C%7D&flags=g&testString=For%20%7B%7Bclient_name%7D%7D.
const NAME_RE = /\{\{\s*([^{}\s]+)\s*\}\}/g;

/**
 * Fills a step prompt. Each {{name}} becomes the input with that name, and
 * {{previous}} becomes the output of the step before. The prompt is read once and
 * values go in exactly as they are, so nothing inside a file is filled in.
 */
export function fillPrompt(template: string, values: Record<string, string>, previous: string): string {
  const known = new Map([...Object.entries(values), ["previous", previous]]);
  return template.replace(NAME_RE, (whole, name: string) => known.get(name) ?? whole);
}

const KEY_MAX = 30;

/** Turns a label into a prompt name, such as "Client notes" into client_notes. */
export function inputKey(label: string): string {
  // Accepts: runs of anything but a-z and 0-9, so "Client notes!" becomes "client_notes_".
  // Rejects: nothing; plain letters and digits are left as they are ("notes2" stays "notes2").
  // https://regex101.com/?regex=%5B%5Ea-z0-9%5D%2B&flags=g&testString=client%20notes!
  const key = label.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  // Accepts: underscores at the start or end, as in "_client_notes_".
  // Rejects: underscores in the middle, as in "client_notes".
  // https://regex101.com/?regex=%5E_%2B%7C_%2B%24&flags=g&testString=_client_notes_
  const trim = (s: string) => s.replace(/^_+|_+$/g, "");
  return trim(trim(key).slice(0, KEY_MAX)) || "input";
}

/** A name a saved input already has. It is kept as it is, because the prompts use it. */
export const isInputKey = (key: unknown): key is string => typeof key === "string" && key.length <= KEY_MAX && /^[a-z0-9_]+$/.test(key);

/** The name a prompt uses for an input. A saved input keeps its name when its label changes, so its prompts still work. */
export const inputName = (x: { key?: string; label: string }): string => x.key || inputKey(x.label);

export type NameIssue = { step: number; name: string; message: string };

/** The {{names}} a prompt uses, in order, without repeats. */
export function promptNames(prompt: string): string[] {
  return Array.from(new Set(Array.from(prompt.matchAll(NAME_RE), (m) => m[1])));
}

/**
 * Checks every {{name}} in the steps. A name must be an input's name, or
 * {{previous}} in any step but the first. Returns one issue per bad name.
 */
export function checkNames(inputKeys: string[], steps: { prompt: string }[]): NameIssue[] {
  const known = new Set(inputKeys.length ? inputKeys : DEFAULT_INPUTS.map((i) => i.key));
  return steps.flatMap((s, i) =>
    promptNames(s.prompt)
      .filter((name) => !known.has(name) && !(name === "previous" && i > 0))
      .map((name) => ({
        step: i,
        name,
        message:
          name === "previous"
            ? `Step ${i + 1}: {{previous}} has no step before it.`
            : `Step ${i + 1}: {{${name}}} is not an input. Add an input with that name or change the prompt.`,
      })),
  );
}
