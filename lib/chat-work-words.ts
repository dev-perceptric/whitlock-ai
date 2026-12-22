// Matches: "against our NDA playbook". Rejects: "play the book".
// https://regex101.com/?regex=%5Cbplaybooks%3F%5Cb&flags=gi&testString=against%20our%20NDA%20playbook
const PLAYBOOK = /\bplaybooks?\b/i;
// Matches: "redline this", "mark up the lease", "suggest edits", "make changes to it", "rewrite clause 4", "change the term to". Rejects: "change of control", "What is the term?".
// https://regex101.com/?regex=%5Cb(redlin%5Cw*%7Cmark%20(it%20)%3Fup%7Ctracked%20changes%7C(suggest%7Cpropose%7Cmake)%5Cb%5B%5E.%3F%5D%7B0%2C40%7D%5Cb(edits%3F%7Cchanges%3F)%7Crewrite%7Creword%7Camend%20(the%7Cthis%7Cit)%7Cchange%20(the%7Cthis%7Cit))%5Cb&flags=gi&testString=Please%20redline%20this.%20Is%20there%20a%20change%20of%20control%20clause%3F
const EDITS = /\b(redlin\w*|mark (it )?up|tracked changes|(suggest|propose|make)\b[^.?]{0,40}\b(edits?|changes?)|rewrite|reword|amend (the|this|it)|change (the|this|it))\b/i;

/** Whether a message asks for work on a file: a playbook check, edits, or neither. */
export function asksForWork(text: string): "playbook" | "edits" | null {
  if (PLAYBOOK.test(text)) return "playbook";
  return EDITS.test(text) ? "edits" : null;
}
