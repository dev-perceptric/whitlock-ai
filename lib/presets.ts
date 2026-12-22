// Column kinds and ready-made column sets for review tables.

export const KINDS = ["text", "verbatim", "date", "money", "yes_no", "number", "list", "tag", "playbook"] as const;
export type ColumnKind = (typeof KINDS)[number];

export const KIND_LABEL: Record<ColumnKind, string> = {
  text: "Text",
  verbatim: "Verbatim",
  date: "Date",
  money: "Money",
  yes_no: "Yes / No",
  number: "Number",
  list: "List",
  tag: "Pick from a list",
  playbook: "Playbook rule",
};

export type PresetColumn = { label: string; question: string; kind: ColumnKind; options?: string[] };
export type ColumnSet = { id: string; name: string; description: string; columns: PresetColumn[] };

export const COLUMN_SETS: ColumnSet[] = [
  {
    id: "nda",
    name: "NDA review",
    description: "Parties, term, scope of confidential information and remedies.",
    columns: [
      { label: "Parties", question: "Who are the parties to this agreement?", kind: "list" },
      { label: "Effective date", question: "What is the effective date?", kind: "date" },
      { label: "Mutual?", question: "Is the agreement mutual (both parties disclose and receive)?", kind: "yes_no" },
      { label: "Term", question: "How long do the confidentiality obligations last?", kind: "text" },
      { label: "Non-solicit", question: "Is there a non-solicitation clause? Quote it.", kind: "verbatim" },
      { label: "Governing law", question: "What law governs this agreement?", kind: "text" },
    ],
  },
  {
    id: "lease",
    name: "Lease abstract",
    description: "Rent, term, renewal and the clauses landlords negotiate most.",
    columns: [
      { label: "Landlord", question: "Who is the landlord?", kind: "text" },
      { label: "Tenant", question: "Who is the tenant?", kind: "text" },
      { label: "Commencement", question: "What is the commencement date?", kind: "date" },
      { label: "Expiration", question: "What is the expiration date?", kind: "date" },
      { label: "Base rent", question: "What is the base rent?", kind: "money" },
      { label: "Renewal option", question: "Does the tenant have a renewal option?", kind: "yes_no" },
      { label: "Assignment", question: "What does the lease say about assignment and subletting?", kind: "text" },
    ],
  },
  {
    id: "merger",
    name: "Merger agreement",
    description: "Deal terms, conditions, termination fees and change of control.",
    columns: [
      { label: "Parties", question: "Who are the parties to the merger?", kind: "list" },
      { label: "Consideration", question: "What is the merger consideration per share or in total?", kind: "money" },
      { label: "Termination fee", question: "What is the termination fee, and when is it payable?", kind: "money" },
      { label: "Outside date", question: "What is the outside date (end date)?", kind: "date" },
      { label: "Closing conditions", question: "What are the main conditions to closing?", kind: "list" },
      { label: "Governing law", question: "What law governs this agreement?", kind: "text" },
    ],
  },
  {
    id: "employment",
    name: "Employment agreement",
    description: "Pay, term, restrictive covenants and severance.",
    columns: [
      { label: "Employee", question: "Who is the employee?", kind: "text" },
      { label: "Start date", question: "What is the start date?", kind: "date" },
      { label: "Base salary", question: "What is the base salary?", kind: "money" },
      { label: "Non-compete", question: "Is there a non-compete? Quote it.", kind: "verbatim" },
      { label: "Severance", question: "What severance is the employee owed, and when?", kind: "text" },
      { label: "At will?", question: "Is the employment at will?", kind: "yes_no" },
    ],
  },
  {
    id: "contract",
    name: "Commercial contract",
    description: "Term, termination, liability, assignment and change of control.",
    columns: [
      { label: "Parties", question: "Who are the parties to this agreement?", kind: "list" },
      { label: "Effective date", question: "What is the effective date?", kind: "date" },
      { label: "Term", question: "How long does the agreement last, and does it renew?", kind: "text" },
      { label: "Termination", question: "How can a party terminate, and how much notice is required?", kind: "text" },
      { label: "Liability cap", question: "Is liability capped? If so, at what amount?", kind: "money" },
      { label: "Assignment", question: "Can the agreement be assigned without consent?", kind: "yes_no" },
      { label: "Governing law", question: "What law governs this agreement?", kind: "text" },
    ],
  },
];

export type StarterPrompt = { title: string; prompt: string };

/** Prompts every new firm starts with in its Library. */
export const STARTER_PROMPTS: StarterPrompt[] = [
  { title: "Summarize a contract", prompt: "Summarize the key terms of this agreement in a table: parties, term, payment, termination, liability, and governing law." },
  { title: "Find change of control", prompt: "Which agreements have a change of control clause? Quote each one and say what triggers it." },
  { title: "Draft a client email", prompt: "Draft a short email to the client explaining the main risks in these documents, in plain English." },
  { title: "Compare two versions", prompt: "Compare the indemnification clauses across these agreements and list the differences." },
  { title: "Build a chronology", prompt: "Build a timeline of key events with dates, from all the documents in this Vault, citing each one." },
  { title: "Spot missing terms", prompt: "Which standard terms are missing from these NDAs (term, exclusions, return of information, remedies)?" },
];
