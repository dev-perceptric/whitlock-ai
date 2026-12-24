import { BAD_REQUEST, HttpError } from "./errors";

// The court details that turn a draft into a filing. Safe to import in the browser.

export const PAPERS = ["standard", "california"] as const;
export type Paper = (typeof PAPERS)[number];

export type Court = {
  paper: Paper;
  /** The court's full name, one line each. */
  court: string;
  /** The people or companies on each side, one line each, and what the court calls them. */
  first: string;
  firstRole: string;
  second: string;
  secondRole: string;
  caseNumber: string;
  /** What the paper is, such as "Motion to Dismiss". */
  title: string;
  judge: string;
  hearing: string;
  /** The lawyer who signs, and how to reach them, one line each. */
  signer: string;
  barNumber: string;
  contact: string;
  /** Who the lawyer speaks for, such as "Plaintiff Maria Reyes". */
  client: string;
};

export const PAPER_LABEL: Record<Paper, string> = { standard: "Standard court paper", california: "California pleading paper" };
export const ROLES = ["Plaintiff", "Defendant", "Petitioner", "Respondent", "Appellant", "Appellee"];

export const EMPTY_COURT: Court = { paper: "standard", court: "", first: "", firstRole: "Plaintiff", second: "", secondRole: "Defendant", caseNumber: "", title: "", judge: "", hearing: "", signer: "", barNumber: "", contact: "", client: "" };

/** California's court name sits on lines 8 and 9, because the case title starts on line 11. */
const CA_COURT_LINES = 2;
const CA_COURT_CHARS = 52;
/** The lawyer's details fill the space beside lines 1 to 7, at two typed lines for each number. */
const CA_COUNSEL_LINES = 14;
const CA_COUNSEL_CHARS = 38;

/** The filled lines of a box. */
export const linesIn = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/** Everything rule 2.111(1) asks for at the top left of a California paper. */
export const counselLines = (c: Court) => [`${c.signer.trim()}${c.barNumber.trim() ? ` (SBN ${c.barNumber.trim()})` : ""}`, ...linesIn(c.contact), ...(c.client.trim() ? [`Attorney for ${c.client.trim()}`] : [])];

/** Lines the text takes once long ones wrap. */
const wrapped = (lines: string[], chars: number) => lines.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / chars)), 0);

export function courtProblem(c: Court): string {
  if (!linesIn(c.court).length) return "Please add the court's name.";
  if (c.paper === "california" && wrapped(linesIn(c.court), CA_COURT_CHARS) > CA_COURT_LINES) return "The court's name has to fit on two lines on California paper.";
  return "";
}
export const caseProblem = (c: Court) => (linesIn(c.first).length && linesIn(c.second).length ? "" : "Please add a name for each side.");
export const titleProblem = (c: Court) => (c.title.trim() ? "" : "Please add the title of the paper.");
export function signerProblem(c: Court): string {
  if (!c.signer.trim()) return "Please add the name of the person who signs.";
  if (!linesIn(c.contact).length) return "Please add the signer's address, phone and email.";
  if (c.paper === "california" && wrapped(counselLines(c), CA_COUNSEL_CHARS) > CA_COUNSEL_LINES) return "The signer's details are too long for the space at the top of California paper. Try shorter lines.";
  return "";
}

const MAX_SHORT = 200;
const MAX_LONG = 1200;
const LONG: ReadonlySet<string> = new Set<keyof Court>(["court", "first", "second", "hearing", "contact"]);

/** Read court details from a request body. Null when the draft isn't for a court. */
export function readCourt(value: unknown): Court | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "object") throw new HttpError(BAD_REQUEST, "The court details could not be read.");
  const raw = value as Record<string, unknown>;
  const paper = PAPERS.find((p) => p === raw.paper);
  if (!paper) throw new HttpError(BAD_REQUEST, "Please pick a kind of court paper.");
  const text = (key: keyof Court) => {
    const v = raw[key] ?? "";
    if (typeof v !== "string" || v.length > (LONG.has(key) ? MAX_LONG : MAX_SHORT)) throw new HttpError(BAD_REQUEST, "One of the court details is too long.");
    return v;
  };
  const c = Object.fromEntries(Object.keys(EMPTY_COURT).map((k) => [k, k === "paper" ? paper : text(k as keyof Court)])) as Court;
  const problem = courtProblem(c) || caseProblem(c) || titleProblem(c) || signerProblem(c);
  if (problem) throw new HttpError(BAD_REQUEST, problem);
  return c;
}
