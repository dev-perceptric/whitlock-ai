// Small typed wrapper over Office.js for the Word task pane. Browser only.
// Office.js is loaded from Microsoft's CDN when the pane opens inside Word.
import { narrowEdit } from "./narrow-edit";

type SearchOptions = { matchCase: boolean };
export type WordRange = {
  text: string;
  load: (props: string) => WordRange;
  insertText: (text: string, location: "Replace" | "After" | "End") => WordRange;
  insertComment: (text: string) => unknown;
  expandTo: (other: WordRange) => WordRange;
  delete: () => void;
  search: (text: string, o: SearchOptions) => RangeList;
  select: () => void;
};
type RangeList = { items: WordRange[]; load: (props: string) => RangeList };
type ParagraphList = { items: { text: string }[]; load: (props: string) => ParagraphList };
export type WordContext = {
  document: {
    body: { text: string; load: (p: string) => unknown; paragraphs: ParagraphList; search: (text: string, o: SearchOptions) => RangeList };
    getSelection: () => WordRange;
    changeTrackingMode: string;
    load: (p: string) => unknown;
  };
  sync: () => Promise<void>;
};
type AsyncResult<T> = { status: string; value: T; error?: { message: string } };
type OfficeFile = {
  sliceCount: number;
  getSliceAsync: (index: number, cb: (r: AsyncResult<{ data: number[] | Uint8Array }>) => void) => void;
  closeAsync: () => void;
};
export type Dialog = { addEventHandler: (type: string, fn: (arg: { message?: string; error?: number }) => void) => void; close: () => void };
type OfficeApi = {
  onReady: () => Promise<{ host: string | null }>;
  context: {
    ui: {
      displayDialogAsync: (url: string, opts: { height: number; width: number; displayInIframe?: boolean }, cb: (r: AsyncResult<Dialog>) => void) => void;
      messageParent: (message: string) => void;
    };
    document?: {
      url?: string;
      getFileAsync: (type: string, opts: { sliceSize: number }, cb: (r: AsyncResult<OfficeFile>) => void) => void;
    };
  };
  FileType?: { Compressed: string };
  EventType: { DialogMessageReceived: string; DialogEventReceived: string };
};
type WordApi = { run: <T>(fn: (ctx: WordContext) => Promise<T>) => Promise<T> };
type OfficeWindow = Window & { Office?: OfficeApi; Word?: WordApi };

const OFFICE_JS = "https://appsforoffice.microsoft.com/lib/1/hosted/office.js";
/** Word's search takes at most 255 characters. */
const MAX_SEARCH = 255;
const DIALOG_HEIGHT = 60;
const DIALOG_WIDTH = 30;
/** Office.js reads the file in slices of at most 4 MB. */
const SLICE_BYTES = 4_194_304;
/** Turn bytes into base64 this many at a time, to keep String.fromCharCode within its argument limit. */
const B64_CHUNK = 32_768;

const win = () => window as OfficeWindow;

/** Load Office.js once. Office.js removes history.pushState, which Next.js needs, so put it back. */
export async function loadOffice(): Promise<OfficeApi | null> {
  if (!win().Office) {
    const { pushState, replaceState } = window.history;
    await new Promise<void>((resolve) => {
      const s = document.createElement("script");
      s.src = OFFICE_JS;
      s.onload = () => resolve();
      s.onerror = () => resolve();
      document.head.appendChild(s);
    });
    window.history.pushState = pushState;
    window.history.replaceState = replaceState;
  }
  const office = win().Office;
  if (!office) return null;
  await office.onReady();
  return office;
}

/** True when the page runs inside Word (Word.run is there). */
export function inWord(): boolean {
  return Boolean(win().Word);
}

function word(): WordApi {
  const w = win().Word;
  if (!w) throw new Error("Open this panel inside Microsoft Word.");
  return w;
}

export function selectionText(): Promise<string> {
  return word().run(async (ctx) => {
    const sel = ctx.document.getSelection().load("text");
    await ctx.sync();
    return sel.text;
  });
}

export function documentParagraphs(): Promise<string[]> {
  return word().run(async (ctx) => {
    const paras = ctx.document.body.paragraphs.load("text");
    await ctx.sync();
    return paras.items.map((p) => p.text);
  });
}

// Word search treats "^" as a special code. Matches the "^" in "a^b"; nothing in "ab".
// https://regex101.com/?regex=%5C%5E&testString=a%5Eb
const escapeSearch = (text: string) => text.replace(/\^/g, "^^");

export type EditToApply = { find: string; replace: string; reason: string };

export type EditOutcome = "applied" | "repeated" | "missing";

/** One line for the lawyer about edits that were not made. Empty when all were. */
export function skippedNote(done: EditOutcome[]): string {
  const count = (o: EditOutcome) => done.filter((d) => d === o).length;
  const say = (n: number, why: string) => (n ? `${n} ${n === 1 ? "change was" : "changes were"} not made because ${why}.` : "");
  return [say(count("repeated"), "the wording appears more than once, so please make it by hand in the right place"), say(count("missing"), "the wording was not found")].filter(Boolean).join(" ");
}

/**
 * Apply edits as tracked changes, each with its reason as a comment.
 * Text longer than Word's search limit is found by its start and end.
 * Returns what happened to each edit. Wording that appears more than once is left alone,
 * because Word cannot tell us which one was meant.
 */
export function applyTrackedEdits(edits: EditToApply[]): Promise<EditOutcome[]> {
  return word().run(async (ctx) => {
    ctx.document.load("changeTrackingMode");
    await ctx.sync();
    const before = ctx.document.changeTrackingMode;
    // Office.js reads this setter: every change below is tracked.
    Reflect.set(ctx.document, "changeTrackingMode", "TrackAll");
    const body = ctx.document.body;
    const opts = { matchCase: true };
    const found = edits.map((e) => {
      const head = body.search(escapeSearch(e.find.slice(0, MAX_SEARCH)), opts).load("text");
      const tail = e.find.length > MAX_SEARCH ? body.search(escapeSearch(e.find.slice(-MAX_SEARCH)), opts).load("text") : null;
      return { e, head, tail };
    });
    await ctx.sync();
    // Inside each found span, look for just the words that change, so the rest of the clause is left alone.
    const spans = found.map(({ e, head, tail }) => {
      const start = head.items[0];
      const end = tail ? tail.items[0] : start;
      if (!start || !end) return "missing" as const;
      if (head.items.length > 1 || (tail && tail.items.length > 1)) return "repeated" as const;
      const range = tail ? start.expandTo(end) : start;
      const small = narrowEdit(e.find, e.replace);
      const inner = small.find !== e.find && small.find.length <= MAX_SEARCH ? range.search(escapeSearch(small.find), opts).load("text") : null;
      return { e, range, small, inner };
    });
    await ctx.sync();
    const applied = spans.map((x): EditOutcome => {
      if (typeof x === "string") return x;
      // The changing words must be unique inside the clause too; otherwise the whole clause is replaced.
      const target = x.inner?.items.length === 1 ? x.inner.items[0] : undefined;
      const range = target ?? x.range;
      const replace = target ? x.small.replace : x.e.replace;
      range.insertComment(x.e.reason);
      if (replace) range.insertText(replace, "Replace");
      else range.delete();
      return "applied";
    });
    await ctx.sync();
    // Leave the person's own Track Changes setting as we found it.
    Reflect.set(ctx.document, "changeTrackingMode", before);
    await ctx.sync();
    return applied;
  });
}

/** Select the first place the text appears, so the lawyer can see the issue in the document. */
export function goToText(text: string): Promise<boolean> {
  return word().run(async (ctx) => {
    const hits = ctx.document.body.search(escapeSearch(text.slice(0, MAX_SEARCH)), { matchCase: true }).load("text");
    await ctx.sync();
    const first = hits.items[0];
    if (!first) return false;
    first.select();
    await ctx.sync();
    return true;
  });
}

// Strips Markdown heading marks at the start of a line. Matches "## " in "## Terms"; nothing in "Terms".
// https://regex101.com/?regex=%5E%23%7B1%2C6%7D%5Cs%2B&flags=gm&testString=%23%23%20Terms
const HEADING_RE = /^#{1,6}\s+/gm;
// Strips bold marks. Matches "**" in "**Term**"; nothing in "Term".
// https://regex101.com/?regex=%5C*%5C*&testString=**Term**
const BOLD_RE = /\*\*/g;

/** Insert plain text after the cursor or selection. */
export function insertAtCursor(text: string): Promise<void> {
  const plain = text.replace(HEADING_RE, "").replace(BOLD_RE, "");
  return word().run(async (ctx) => {
    ctx.document.getSelection().insertText(plain, "After");
    await ctx.sync();
  });
}

/** Open the sign-in dialog. Resolves with the token the dialog sends back. */
export function signInDialog(office: OfficeApi, url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    office.context.ui.displayDialogAsync(url, { height: DIALOG_HEIGHT, width: DIALOG_WIDTH }, (r) => {
      if (r.error) return reject(new Error(r.error.message));
      const dialog = r.value;
      dialog.addEventHandler(office.EventType.DialogMessageReceived, (arg) => {
        dialog.close();
        try {
          resolve((JSON.parse(arg.message ?? "{}") as { token?: string }).token ?? "");
        } catch {
          reject(new Error("Sign-in failed."));
        }
      });
      dialog.addEventHandler(office.EventType.DialogEventReceived, () => reject(new Error("Sign-in window closed.")));
    });
  });
}

/** In the dialog: send the token back to the task pane. */
export function sendToPane(office: OfficeApi, token: string): void {
  // Opened in an ordinary browser tab there is no pane to answer.
  if (!office.context?.ui) throw new Error("This page works inside Word or Outlook. Open Whitlock there and choose Sign in.");
  office.context.ui.messageParent(JSON.stringify({ token }));
}

/** The open document's file name, from its URL ("Lease.docx"), or "" for a new unsaved file. */
export function documentName(): string {
  const url = win().Office?.context.document?.url ?? "";
  // Splits a path on "/" or "\\". Matches the "/" in "docs/Lease.docx" and the "\\" in "C:\\Lease.docx"; nothing in "Lease.docx".
  // https://regex101.com/?regex=%5B%5C%5C%2F%5D&testString=C%3A%5CLease.docx
  const last = url.split(/[\\/]/).pop() ?? "";
  try {
    return decodeURIComponent(last);
  } catch {
    // A file on disk can have a plain "%" in its name, as in "50% JV.docx".
    return last;
  }
}

function readSlice(file: OfficeFile, index: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    file.getSliceAsync(index, (r) => (r.status === "succeeded" ? resolve(Uint8Array.from(r.value.data)) : reject(new Error(r.error?.message ?? "Word could not read the file.")))),
  );
}

/** The open Word document as a .docx file, base64-encoded. */
export async function documentBase64(): Promise<string> {
  const office = win().Office;
  const doc = office?.context.document;
  if (!office?.FileType || !doc) throw new Error("Open this panel inside Microsoft Word.");
  const fileType = office.FileType.Compressed;
  const file = await new Promise<OfficeFile>((resolve, reject) =>
    doc.getFileAsync(fileType, { sliceSize: SLICE_BYTES }, (r) => (r.status === "succeeded" ? resolve(r.value) : reject(new Error(r.error?.message ?? "Word could not read the file.")))),
  );
  try {
    // One slice at a time, in order, as Office.js expects.
    const slices = await Array.from({ length: file.sliceCount }, (_, i) => i).reduce<Promise<Uint8Array[]>>(
      async (prev, i) => [...(await prev), await readSlice(file, i)],
      Promise.resolve([]),
    );
    const bytes = Uint8Array.from(slices.flatMap((sl) => Array.from(sl)));
    const chunks = Array.from({ length: Math.ceil(bytes.length / B64_CHUNK) }, (_, i) => String.fromCharCode(...bytes.subarray(i * B64_CHUNK, (i + 1) * B64_CHUNK)));
    return btoa(chunks.join(""));
  } finally {
    file.closeAsync();
  }
}
