// The sample Vault every new firm starts with: three short made-up contracts, a filled
// review table and a thread with citations. All parties and facts are invented.

export type SampleFile = { filename: string; text: string };

export const SAMPLE_VAULT = "Sample contracts";
export const SAMPLE_TABLE = "Key terms (sample)";
export const SAMPLE_THREAD = "Sample: Which contracts can we end early?";
export const SAMPLE_NOTE = "Made-up contracts so you can try Whitlock. Delete them any time.";

export const SAMPLE_FILES: SampleFile[] = [
  {
    filename: "Sample - Software services agreement.txt",
    text: [
      "SOFTWARE SERVICES AGREEMENT",
      "",
      "This Software Services Agreement is made between Northwind Analytics, Inc. (\"Provider\") and Harbor Freight Partners LLC (\"Customer\").",
      "",
      "1. Term. This Agreement starts on the Effective Date and continues for an initial term of three (3) years. It then renews for one-year terms unless either party gives notice of non-renewal at least ninety (90) days before the end of the current term.",
      "",
      "2. Fees. Customer will pay the fees in each Order Form within thirty (30) days of invoice.",
      "",
      "3. Termination for convenience. Customer may terminate this Agreement for convenience on sixty (60) days' written notice to Provider.",
      "",
      "4. Limitation of liability. Each party's total liability under this Agreement is capped at the fees paid by Customer in the twelve (12) months before the claim.",
      "",
      "5. Governing law. This Agreement is governed by the laws of the State of New York.",
    ].join("\n"),
  },
  {
    filename: "Sample - Office lease.txt",
    text: [
      "OFFICE LEASE",
      "",
      "This Lease is made between Granite Tower Owner LP (\"Landlord\") and Harbor Freight Partners LLC (\"Tenant\") for Suite 1400 at 200 Granite Street.",
      "",
      "1. Term. The term of this Lease is ten (10) years starting on the Commencement Date.",
      "",
      "2. Rent. Tenant will pay base rent of $48,000 per month, rising by three percent (3%) each year.",
      "",
      "3. Early termination. Tenant has no right to terminate this Lease early. Landlord may terminate only after an Event of Default that Tenant does not cure within thirty (30) days.",
      "",
      "4. Liability. Landlord's liability is limited to its interest in the Building.",
      "",
      "5. Governing law. This Lease is governed by the laws of the State of Illinois.",
    ].join("\n"),
  },
  {
    filename: "Sample - Supply agreement.txt",
    text: [
      "SUPPLY AGREEMENT",
      "",
      "This Supply Agreement is made between Cobalt Components Ltd. (\"Supplier\") and Harbor Freight Partners LLC (\"Buyer\").",
      "",
      "1. Term. This Agreement has a term of two (2) years from the Effective Date.",
      "",
      "2. Orders. Buyer will place purchase orders at least fourteen (14) days before the delivery date.",
      "",
      "3. Termination for convenience. Either party may terminate this Agreement for convenience on one hundred twenty (120) days' written notice.",
      "",
      "4. Limitation of liability. Supplier's total liability is capped at two million dollars ($2,000,000).",
      "",
      "5. Governing law. This Agreement is governed by the laws of the State of Delaware.",
    ].join("\n"),
  },
];

export type SampleColumn = { label: string; question: string; kind: string; answers: { answer: string; quote: string }[] };

/** One answer per file, in the order of SAMPLE_FILES. Each quote is copied from that file. */
export const SAMPLE_COLUMNS: SampleColumn[] = [
  {
    label: "Governing law",
    question: "What law governs this agreement?",
    kind: "text",
    answers: [
      { answer: "New York", quote: "This Agreement is governed by the laws of the State of New York." },
      { answer: "Illinois", quote: "This Lease is governed by the laws of the State of Illinois." },
      { answer: "Delaware", quote: "This Agreement is governed by the laws of the State of Delaware." },
    ],
  },
  {
    label: "Term",
    question: "How long is the term, and does it renew?",
    kind: "text",
    answers: [
      { answer: "3 years, then renews yearly unless notice is given 90 days before the end", quote: "continues for an initial term of three (3) years" },
      { answer: "10 years", quote: "The term of this Lease is ten (10) years starting on the Commencement Date." },
      { answer: "2 years", quote: "This Agreement has a term of two (2) years from the Effective Date." },
    ],
  },
  {
    label: "Termination for convenience",
    question: "Can our client end the contract early without cause? On how much notice?",
    kind: "text",
    answers: [
      { answer: "Yes, on 60 days' written notice", quote: "Customer may terminate this Agreement for convenience on sixty (60) days' written notice to Provider." },
      { answer: "No", quote: "Tenant has no right to terminate this Lease early." },
      { answer: "Yes, either party, on 120 days' written notice", quote: "Either party may terminate this Agreement for convenience on one hundred twenty (120) days' written notice." },
    ],
  },
  {
    label: "Liability cap",
    question: "Is liability capped? At what amount?",
    kind: "text",
    answers: [
      { answer: "Fees paid in the 12 months before the claim", quote: "capped at the fees paid by Customer in the twelve (12) months before the claim" },
      { answer: "Landlord's interest in the Building", quote: "Landlord's liability is limited to its interest in the Building." },
      { answer: "$2,000,000", quote: "Supplier's total liability is capped at two million dollars ($2,000,000)." },
    ],
  },
];

export const SAMPLE_QUESTION = "Which of these contracts can our client end early, and on how much notice?";

/** The answer cites [1] to [3]: the termination clause of each file, in file order. */
export const SAMPLE_ANSWER = [
  "Two of the three contracts let Harbor Freight end them early:",
  "",
  "- **Software services agreement:** Harbor Freight can terminate for convenience on 60 days' written notice [1].",
  "- **Supply agreement:** either party can terminate for convenience on 120 days' written notice [3].",
  "- **Office lease:** no early exit. The tenant has no right to terminate early [2].",
  "",
  "If the goal is to cut costs soon, the software agreement is the fastest to end.",
].join("\n");
