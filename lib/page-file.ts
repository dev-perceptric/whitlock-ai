/** How marking a quote went. "part": only its first words were found. "scan": the cited page is a picture with no text to mark. */
export type QuoteMark = "marked" | "part" | "scan" | "missing";

/** A file drawn as pages: a PDF or a Word file. */
export interface PageFile {
  readonly count: number;
  /** Which found place is shown now, from 0. */
  readonly place: number;
  goTo(page: number): void;
  pageNow(): number;
  setZoom(zoom: number): number;
  resize(): void;
  showQuote(quote: string, page: number | null): Promise<QuoteMark>;
  find(words: string): Promise<number>;
  step(by: 1 | -1): number;
  close(): void;
}

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 3;
export const ZOOM_STEP = 0.25;

export type PageKind = "pdf" | "word";

/** Whether a file can be drawn as pages. Other files are shown as text. */
export function pageKind(filename: string): PageKind | null {
  const name = filename.toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  return name.endsWith(".docx") ? "word" : null;
}

/** Open failures the viewer can explain. */
export type PageProblem = "locked" | "broken" | "gone" | "network";

const HTTP_AUTH = [401, 403];
const NOT_FOUND = 404;

/** Why a file did not open, from the error the reader gives. */
export function problemOf(err: unknown): PageProblem {
  const { name = "", status = 0 } = (err ?? {}) as { name?: string; status?: number };
  if (name === "PasswordException") return "locked";
  if (name === "InvalidPDFException") return "broken";
  return status === NOT_FOUND || HTTP_AUTH.includes(status) ? "gone" : "network";
}
