import { HttpError } from "./errors";

// Which threads are being answered right now, so Stop can end the work and a
// thread gives one answer at a time. Kept in memory: the app runs as one process,
// and an answer never outlives it.

const CONFLICT = 409;
const KEY = Symbol.for("whitlock.chat-runs");
type Holder = { [KEY]?: Map<string, AbortController> };

/** Next.js can load this file once per route, so the list lives on globalThis. */
function runs(): Map<string, AbortController> {
  const g = globalThis as Holder;
  return (g[KEY] ??= new Map());
}

export function startRun(chatId: string): AbortSignal {
  if (runs().has(chatId)) throw new HttpError(CONFLICT, "Whitlock is still answering in this thread. Please wait for it to finish, or press Stop.");
  const ctrl = new AbortController();
  runs().set(chatId, ctrl);
  return ctrl.signal;
}

export const endRun = (chatId: string): void => void runs().delete(chatId);
export const isRunning = (chatId: string): boolean => runs().has(chatId);

/** Ask a running answer to stop. False when nothing is running. */
export function stopRun(chatId: string): boolean {
  const ctrl = runs().get(chatId);
  ctrl?.abort();
  return Boolean(ctrl);
}
