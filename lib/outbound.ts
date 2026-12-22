import { HttpError } from "./errors";

const BAD_GATEWAY = 502;
/** Long enough for a slow answer, short enough that a request does not hang. */
const ANSWER_MS = 30_000;
/** For sending or fetching whole files. */
export const FILE_MS = 300_000;

/** Call an outside service, and give up with a clear message when it does not answer. The time covers the whole reply. */
export async function outbound(url: string, init: RequestInit = {}, ms = ANSWER_MS): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  } catch (err) {
    if ((err as Error).name !== "TimeoutError") throw err;
    throw new HttpError(BAD_GATEWAY, `${new URL(url).hostname} did not answer in time. Please try again.`);
  }
}
