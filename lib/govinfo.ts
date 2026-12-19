import "server-only";
import { htmlToText } from "./edgar";

// The US Code and the Code of Federal Regulations from govinfo (US Government
// Publishing Office). GOVINFO_API_KEY is a free api.data.gov key; DEMO_KEY works
// for light use. GOVINFO_URL can point at a test server.

const TIMEOUT_MS = 30_000;
const MAX_HITS = 8;
const DEMO_KEY = "DEMO_KEY";

const base = () => {
  const url = process.env.GOVINFO_URL || "https://api.govinfo.gov";
  return url.endsWith("/") ? url.slice(0, -1) : url;
};
const apiKey = () => process.env.GOVINFO_API_KEY || DEMO_KEY;

export type StatuteCode = "USCODE" | "CFR";
export type StatuteHit = { sectionId: string; citation: string; title: string; date: string; url: string };

async function gpoFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${base()}${path}${sep}api_key=${encodeURIComponent(apiKey())}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`govinfo returned ${res.status}.`);
  return res;
}

// Ids are letters, digits and hyphens, like "USCODE-2024-title42-chap7-subchapII-sec411".
const isSafeId = (s: string) => s.length > 0 && Array.from(s).every((ch) => ch === "-" || ch === "." || (ch >= "0" && ch <= "9") || (ch.toLowerCase() >= "a" && ch.toLowerCase() <= "z"));

/** "USCODE-2024-title42-chap7-sec411" becomes "42 U.S.C. § 411"; "CFR-2026-title7-vol7-sec760-2202" becomes "7 C.F.R. § 760.2202". */
export function citationFor(granuleId: string): string {
  const parts = granuleId.split("-");
  const title = parts.find((p) => p.startsWith("title"))?.slice("title".length) ?? "";
  const secAt = parts.findIndex((p) => p.startsWith("sec"));
  if (!title || secAt < 0) return granuleId;
  const section = [parts[secAt].slice("sec".length), ...parts.slice(secAt + 1)];
  return parts[0] === "CFR" ? `${title} C.F.R. § ${section.join(".")}` : `${title} U.S.C. § ${section.join("-")}`;
}

/** The public page for a section. */
export const sectionUrl = (packageId: string, granuleId: string) => `https://www.govinfo.gov/app/details/${packageId}/${granuleId}`;

type SearchRow = { title?: string; packageId?: string; granuleId?: string; dateIssued?: string };

/** Search one code. Words in quotes search for the exact phrase. */
export async function searchStatutes(q: string, code: StatuteCode): Promise<StatuteHit[]> {
  const res = await gpoFetch("/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: `collection:${code} ${q}`, pageSize: MAX_HITS, offsetMark: "*" }),
  });
  const data = (await res.json()) as { results?: SearchRow[] };
  return (data.results ?? [])
    .filter((r) => r.packageId && r.granuleId)
    .map((r) => ({
      sectionId: `${r.packageId}/${r.granuleId}`,
      citation: citationFor(r.granuleId ?? ""),
      title: r.title ?? "",
      date: r.dateIssued ?? "",
      url: sectionUrl(r.packageId ?? "", r.granuleId ?? ""),
    }));
}

export type Section = { citation: string; url: string; text: string };

/** The text of one section, by the sectionId from searchStatutes ("package/granule"). */
export async function readSection(sectionId: string): Promise<Section> {
  const [packageId, granuleId, extra] = sectionId.split("/");
  if (extra !== undefined || !isSafeId(packageId ?? "") || !isSafeId(granuleId ?? "")) throw new Error("Not a section id.");
  const html = await (await gpoFetch(`/packages/${packageId}/granules/${granuleId}/htm`)).text();
  return { citation: citationFor(granuleId), url: sectionUrl(packageId, granuleId), text: htmlToText(html) };
}
