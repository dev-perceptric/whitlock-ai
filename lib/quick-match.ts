// The questions above a list of tools. Each answer names the tools whose facts in the article support it.

export type MatchQuestion = { ask: string; answers: { label: string; tools: string[] }[] };

const LAWYERS: MatchQuestion[] = [
  {
    ask: "What fills most of your week?",
    answers: [
      { label: "Case law research", tools: ["CoCounsel Legal", "Lexis+ with Protégé", "Paxton"] },
      { label: "Case files and documents", tools: ["Whitlock", "Harvey", "Legora"] },
      { label: "Contracts", tools: ["Whitlock", "Spellbook", "Gavel Exec", "LegalOn", "Ivo"] },
      { label: "Matters and billing", tools: ["Clio"] },
    ],
  },
  {
    ask: "Who will use it?",
    answers: [
      { label: "One to three lawyers", tools: ["Whitlock", "Legora", "CoCounsel Legal", "Lexis+ with Protégé", "Clio", "Paxton", "Gavel Exec"] },
      { label: "A small or mid-sized firm", tools: ["Whitlock", "Legora", "CoCounsel Legal", "Clio", "Paxton", "Spellbook", "Gavel Exec"] },
      { label: "A large firm", tools: ["Harvey", "Legora", "CoCounsel Legal", "Lexis+ with Protégé"] },
      { label: "An in-house team", tools: ["Harvey", "Legora", "Spellbook", "LegalOn", "Ivo"] },
    ],
  },
  {
    ask: "Where do you want to work?",
    answers: [
      { label: "Microsoft Word", tools: ["Whitlock", "Harvey", "Legora", "CoCounsel Legal", "Lexis+ with Protégé", "Spellbook", "Gavel Exec", "LegalOn", "Ivo"] },
      { label: "Google Docs", tools: ["Spellbook", "Ivo"] },
      { label: "A web browser", tools: ["Whitlock", "Harvey", "Legora", "CoCounsel Legal", "Lexis+ with Protégé", "Clio", "Paxton", "Gavel Exec"] },
    ],
  },
  {
    ask: "How do you want to buy?",
    answers: [
      { label: "With a published price", tools: ["Whitlock", "Clio", "Paxton", "Gavel Exec"] },
      { label: "After a trial on my own", tools: ["Whitlock", "Lexis+ with Protégé", "Paxton", "Spellbook", "Gavel Exec"] },
      { label: "After a demo and a quote", tools: ["Harvey", "Legora", "CoCounsel Legal", "Lexis+ with Protégé", "Spellbook", "LegalOn", "Ivo"] },
    ],
  },
];

export const QUICK_MATCH: Record<string, MatchQuestion[]> = { "best-ai-for-lawyers": LAWYERS };

const SHOWN = 3;

export type Match = { tool: string; fits: string[] };

/** The tools that fit the most answers, best first. A tool that does not do the work in the first answer is left out. */
export function matchTools(questions: MatchQuestion[], picked: number[]): Match[] {
  const answers = questions.map((q, i) => q.answers[picked[i]]);
  return answers[0].tools
    .map((tool) => ({ tool, fits: answers.filter((a) => a.tools.includes(tool)).map((a) => a.label) }))
    .sort((a, b) => b.fits.length - a.fits.length)
    .slice(0, SHOWN);
}
