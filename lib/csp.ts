// Content Security Policy for every page.
// Scripts need this request's nonce; scripts those scripts add (Office.js, Google's picker) are trusted through 'strict-dynamic'.
// It is sent as Report-Only until CSP_ENFORCE=on, so breaks show in the server log first (see /api/csp-report).

export const REPORT_PATH = "/api/csp-report";

// Word for the web shows the add-in's task pane in a frame on these sites.
export const OFFICE_FRAMES = [
  "https://*.officeapps.live.com",
  "https://*.office.com",
  "https://*.office365.com",
  "https://*.microsoft365.com",
  "https://*.cloud.microsoft",
  "https://*.sharepoint.com",
  "https://*.live.com",
];

const GOOGLE = ["https://apis.google.com", "https://*.googleapis.com", "https://accounts.google.com"];
const GOOGLE_FRAMES = ["https://docs.google.com", "https://drive.google.com", "https://accounts.google.com", "https://content.googleapis.com"];

/** True for the Word and Outlook add-in pages, which Office frames and which talk to Office's servers. */
export function isWordPath(path: string): boolean {
  return ["/word", "/outlook"].some((p) => path === p || path.startsWith(`${p}/`));
}

/** With cloud storage, browsers upload files straight to the bucket, so its address is allowed. */
export function storageOrigin(): string[] {
  if (!process.env.S3_BUCKET) return [];
  const endpoint = process.env.S3_ENDPOINT || `https://s3.${process.env.S3_REGION || "auto"}.amazonaws.com`;
  try {
    return [new URL(endpoint).origin];
  } catch {
    return [];
  }
}

export function cspEnforced(): boolean {
  return process.env.CSP_ENFORCE === "on";
}

/** The header name: enforced or report-only. */
export function cspHeaderName(): string {
  return cspEnforced() ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}

export function buildCsp(nonce: string, path: string, dev = false): string {
  const word = isWordPath(path);
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])]],
    // React sets style attributes, so inline styles stay allowed.
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", "https:"]],
    ["font-src", ["'self'", "data:"]],
    ["connect-src", word ? ["'self'", "https:"] : ["'self'", ...GOOGLE, ...storageOrigin()]],
    ["frame-src", ["'self'", ...GOOGLE_FRAMES]],
    ["worker-src", ["'self'", "blob:"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", word ? ["'self'", ...OFFICE_FRAMES] : ["'none'"]],
    ["report-uri", [REPORT_PATH]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}
