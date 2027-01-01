// Shared by the browser and the server, so no imports from either side.

/** Set on requests from a page nobody is using, so they don't count as activity for the firm's idle sign-out. */
export const UNATTENDED_HEADER = "x-whitlock-unattended";

/** Pages for people who aren't signed in. A 401 there is an answer to show, such as a wrong password. */
const SIGNED_OUT_PAGES = ["/login", "/signup", "/forgot", "/reset", "/join", "/sso"];

/** Where to sign in again after a 401, coming back to this page; null where the page shows the message itself. */
export function signInAgain(path: string, search: string): string | null {
  if (SIGNED_OUT_PAGES.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  return `/login?next=${encodeURIComponent(path + search)}`;
}
