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
