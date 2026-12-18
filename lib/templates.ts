// Starter workflows added to every new firm. Firms can edit or delete them.
// In a step prompt, {{input}} is the text or document the user runs the workflow on,
// and {{previous}} is the output of the step before.

export type WorkflowStep = { title: string; prompt: string };
export type WorkflowTemplate = { name: string; description: string; steps: WorkflowStep[] };

export const TEMPLATES: WorkflowTemplate[] = [
  {
    name: "NDA review",
    description: "Pull out the key terms of an NDA, then flag risky terms and suggest edits.",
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
];

export function fillPrompt(template: string, input: string, previous: string): string {
  return template.replaceAll("{{input}}", input).replaceAll("{{previous}}", previous);
}
