// The questions above a list of tools. Each answer names the tools whose facts in the article support it.

export type MatchQuestion = { ask: string; answers: { label: string; tools: string[] }[] };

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
