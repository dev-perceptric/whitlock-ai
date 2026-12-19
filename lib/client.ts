// Browser helper: call our JSON API and turn errors into readable messages.
export async function api<T = Record<string, unknown>>(
  url: string,
  options: { method?: string; body?: unknown; form?: FormData } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: options.method ?? (options.body !== undefined || options.form ? "POST" : "GET"),
    headers: options.form ? undefined : { "Content-Type": "application/json" },
    body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Non-JSON response (for example, a gateway timeout page).
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error;
    if (res.status === 401) {
      window.location.href = "/login";
    }
    throw new Error(message || `Request failed (${res.status}).`);
  }
  return data as T;
}

export function formatDate(value: string | Date): string {
  return new Date(value).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

/** POST JSON and save the file the server sends back (a Word file, a CSV). */
export async function downloadPost(url: string, body: unknown, fallbackName: string): Promise<void> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error || `Request failed (${res.status}).`);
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
}

// The file name in a Content-Disposition header. In `attachment; filename*=UTF-8''NDA%20draft.docx` it captures "NDA%20draft.docx"; rejects `inline`.
// Test: https://regex101.com/?flavor=javascript&regex=filename%5C%2A%3DUTF-8%27%27%28%5B%5E%3B%5D%2B%29&testString=attachment%3B%20filename%2A%3DUTF-8%27%27NDA%2520draft.docx
const DISPOSITION_RE = /filename\*=UTF-8''([^;]+)/;

function filenameFrom(header: string | null): string {
  const m = header ? DISPOSITION_RE.exec(header) : null;
  return m ? decodeURIComponent(m[1]) : "";
}
