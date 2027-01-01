// Browser helper: call our JSON API and turn errors into readable messages.
import { signInAgain, UNATTENDED_HEADER } from "./sign-in-path";

/** Longer than the gap between two looks for news (components/Bell.tsx), so a person at work is never missed. */
const AWAY_MS = 120_000;
let lastUse = Date.now();
if (typeof window !== "undefined") {
  for (const event of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) {
    window.addEventListener(event, () => (lastUse = Date.now()), { passive: true, capture: true });
  }
}

/** Nobody has touched this page for a while, so its requests are its own and must not hold off the idle sign-out. */
const unattended = () => Date.now() - lastUse > AWAY_MS;

export async function api<T = Record<string, unknown>>(
  url: string,
  options: { method?: string; body?: unknown; form?: FormData } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: options.method ?? (options.body !== undefined || options.form ? "POST" : "GET"),
    headers: { ...(options.form ? {} : { "Content-Type": "application/json" }), ...(unattended() ? { [UNATTENDED_HEADER]: "1" } : {}) },
    body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
  }).catch(() => {
    throw new Error(noConnection());
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON response (for example, a gateway timeout page).
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error;
    const signIn = res.status === 401 ? signInAgain(window.location.pathname, window.location.search) : null;
    if (signIn) window.location.href = signIn;
    throw new Error(message || plainError(res.status));
  }
  return data as T;
}

/** What to say when the request never reached the server. */
function noConnection(): string {
  return navigator.onLine === false
    ? "You're offline. Please check your internet connection and try again."
    : "Whitlock could not be reached. Please check your connection and try again in a moment.";
}

const TOO_LARGE = 413;
const TOO_MANY = 429;
const SERVER_ERROR = 500;

/** Plain words for an error the server did not explain. */
export function plainError(status: number): string {
  if (status === TOO_LARGE) return "This file is too large to send. Please try a smaller one.";
  if (status === TOO_MANY) return "There were too many requests at once. Please wait a minute and try again.";
  if (status >= SERVER_ERROR) return "Something went wrong on our side. Please try again in a moment.";
  return "This could not be done. Please refresh the page and try again.";
}

export function formatDate(value: string | Date): string {
  return new Date(value).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** POST JSON and save the file the server sends back (a Word file, a CSV). Returns the headers, for notes that come with the file. */
export async function downloadPost(url: string, body: unknown, fallbackName: string): Promise<Headers> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || plainError(res.status));
  }
  const blob = await res.blob();
  const name = filenameFrom(res.headers.get("Content-Disposition")) || fallbackName;
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
  return res.headers;
}

// The file name in a Content-Disposition header. In `attachment; filename*=UTF-8''NDA%20draft.docx` it captures "NDA%20draft.docx"; rejects `inline`.
// Test: https://regex101.com/?flavor=javascript&regex=filename%5C%2A%3DUTF-8%27%27%28%5B%5E%3B%5D%2B%29&testString=attachment%3B%20filename%2A%3DUTF-8%27%27NDA%2520draft.docx
const DISPOSITION_RE = /filename\*=UTF-8''([^;]+)/;

function filenameFrom(header: string | null): string {
  const m = header ? DISPOSITION_RE.exec(header) : null;
  return m ? decodeURIComponent(m[1]) : "";
}
