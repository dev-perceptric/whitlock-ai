// Whitlock answers on two addresses: the main one (SITE_URL) shows the homepage and the public pages, and the app's
// (APP_URL) has everything people sign in to. With no SITE_URL, as in development, one address does both jobs.

const PUBLIC = ["/platform", "/practice-areas", "/use-cases", "/industries", "/teams", "/guides", "/pricing", "/contact", "/terms", "/privacy", "/trust", "/.well-known"];

const base = (name: "APP_URL" | "SITE_URL") => (process.env[name] ?? "").replace(/\/$/, "");
const siteHost = () => (base("SITE_URL") ? new URL(base("SITE_URL")).host : null);
const isPublic = (path: string) => path === "/" || PUBLIC.some((p) => path === p || path.startsWith(`${p}/`));

/** A link to a page in the app, such as sign in, from a page on either address. */
export const onApp = (path: string) => `${base("APP_URL")}${path}`;

/** A link to a page on the main address, from a page on either address. */
export const onSite = (path: string) => `${base("SITE_URL")}${path}`;

/** True where the homepage belongs. */
export const isSite = (host: string) => (siteHost() ?? host) === host;

/** Where a request should go instead, or null when it came to the right address. */
export function otherAddress(host: string, path: string, search: string): string | null {
  const site = siteHost();
  if (!site || !base("APP_URL")) return null;
  if (host === `www.${site}`) return onSite(path + search);
  if (host === site && !isPublic(path)) return onApp(path + search);
  return null;
}
