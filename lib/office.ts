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
  };
  sync: () => Promise<void>;
};
type AsyncResult<T> = { status: string; value: T; error?: { message: string } };
export type Dialog = { addEventHandler: (type: string, fn: (arg: { message?: string; error?: number }) => void) => void; close: () => void };
type OfficeApi = {
  onReady: () => Promise<{ host: string | null }>;
  context: {
    ui: {
      displayDialogAsync: (url: string, opts: { height: number; width: number; displayInIframe?: boolean }, cb: (r: AsyncResult<Dialog>) => void) => void;
      messageParent: (message: string) => void;
    };
  };
  EventType: { DialogMessageReceived: string; DialogEventReceived: string };
};
type WordApi = { run: <T>(fn: (ctx: WordContext) => Promise<T>) => Promise<T> };
type OfficeWindow = Window & { Office?: OfficeApi; Word?: WordApi };

const OFFICE_JS = "https://appsforoffice.microsoft.com/lib/1/hosted/office.js";
/** Word's search takes at most 255 characters. */
const MAX_SEARCH = 255;
const DIALOG_HEIGHT = 60;
const DIALOG_WIDTH = 30;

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

/**
 * Apply edits as tracked changes, each with its reason as a comment.
 * Text longer than Word's search limit is found by its start and end.
 * Returns which edits were applied.
 */
export function applyTrackedEdits(edits: EditToApply[]): Promise<boolean[]> {
  return word().run(async (ctx) => {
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
      if (!start || !end) return null;
      const range = tail ? start.expandTo(end) : start;
      const small = narrowEdit(e.find, e.replace);
      const inner = small.find !== e.find && small.find.length <= MAX_SEARCH ? range.search(escapeSearch(small.find), opts).load("text") : null;
      return { e, range, small, inner };
    });
    await ctx.sync();
    const applied = spans.map((x) => {
      if (!x) return false;
      const target = x.inner?.items[0];
      const range = target ?? x.range;
      const replace = target ? x.small.replace : x.e.replace;
      range.insertComment(x.e.reason);
      if (replace) range.insertText(replace, "Replace");
      else range.delete();
      return true;
    });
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
  office.context.ui.messageParent(JSON.stringify({ token }));
}
