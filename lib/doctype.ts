// Guess a document's type from its file name and first page, with simple keywords.
// Shown as a pill in the Vault file list. Users see "Other" when nothing matches.

const RULES: [string, RegExp][] = [
  ["NDA", /\b(non[- ]?disclosure|confidentiality agreement|\bnda\b)/i],
  ["Lease", /\b(lease agreement|landlord|tenant|premises|sublease)\b/i],
  ["Merger Agreement", /\b(merger agreement|agreement and plan of merger|merger sub)\b/i],
  ["Purchase Agreement", /\b(purchase agreement|stock purchase|asset purchase|share purchase)\b/i],
  ["Employment Agreement", /\b(employment agreement|employee|employer|offer letter)\b/i],
  ["Credit Agreement", /\b(credit agreement|loan agreement|borrower|lender)\b/i],
  ["License Agreement", /\b(license agreement|licensor|licensee)\b/i],
  ["Services Agreement", /\b(services agreement|statement of work|master services|\bmsa\b|\bsow\b)/i],
  ["Court Filing", /\b(plaintiff|defendant|court|motion|complaint|petition|docket)\b/i],
  ["Deposition", /\b(deposition|transcript|witness|q\.\s|a\.\s)/i],
  ["Medical Record", /\b(patient|diagnosis|treatment|clinic|hospital|physician)\b/i],
  ["Letter", /\b(dear\s+\w+|sincerely|regards)\b/i],
  ["Memo", /\b(memorandum|memo\b|to:|from:|re:)/i],
  ["Agreement", /\b(agreement|contract|hereby agree|parties)\b/i],
];

export function guessDocType(filename: string, firstPage: string): string {
  const name = filename.replace(/[_.-]+/g, " ");
  for (const [type, re] of RULES) if (re.test(name)) return type;
  const head = firstPage.slice(0, 4000);
  for (const [type, re] of RULES) if (re.test(head)) return type;
  return "Other";
}

const COLORS: Record<string, string> = {
  NDA: "#7c4dda",
  Lease: "#2f7d4f",
  "Merger Agreement": "#2b5fd9",
  "Purchase Agreement": "#2b5fd9",
  "Employment Agreement": "#d4761c",
  "Credit Agreement": "#0f766e",
  "License Agreement": "#9a3412",
  "Services Agreement": "#0369a1",
  "Court Filing": "#b91c1c",
  Deposition: "#a16207",
  "Medical Record": "#be185d",
  Letter: "#57534e",
  Memo: "#57534e",
  Agreement: "#4338ca",
};

export function docTypeColor(type: string): string {
  return COLORS[type] ?? "#a19e96";
}
