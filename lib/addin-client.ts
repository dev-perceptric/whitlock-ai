// Browser side of the Office add-ins: API calls with the add-in's bearer token.

const UNAUTHORIZED = 401;

/** The token was refused: the pane goes back to sign-in. */
export class SignedOut extends Error {}

async function readBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

export async function call<T>(token: string, url: string, body?: unknown, method?: string): Promise<T> {
  const res = await fetch(url, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await readBody(res)) as T & { error?: string };
  if (res.status === UNAUTHORIZED) throw new SignedOut(data.error ?? "Sign in again.");
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status}).`);
  return data;
}
