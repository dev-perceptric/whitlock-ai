import type { NextConfig } from "next";

// Word for the web shows the add-in's task pane in a frame on these sites.
const OFFICE_FRAMES = [
  "'self'",
  "https://*.officeapps.live.com",
  "https://*.office.com",
  "https://*.office365.com",
  "https://*.microsoft365.com",
  "https://*.cloud.microsoft",
  "https://*.sharepoint.com",
  "https://*.live.com",
].join(" ");

const COMMON = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Keep these as plain Node packages on the server instead of bundling them.
  serverExternalPackages: ["pg", "unpdf", "mammoth", "bcryptjs"],
  poweredByHeader: false,
  // Small self-contained server for the Docker image (see Dockerfile).
  output: "standalone",
  // The guides are read from disk when someone opens one, so the server needs the files.
  outputFileTracingIncludes: Object.fromEntries(["/blog", "/blog/[slug]", "/sitemap.xml"].map((page) => [page, ["./content/guides/*.md"]])),
  async headers() {
    return [
      // Everything except the Word and Outlook task panes: never shown in a frame.
      // Path pattern: matches "/chat" and "/wordsmith"; skips "/word", "/word/signin" and "/outlook".
      // https://regex101.com/?regex=%5E%2F((%3F!(%3F%3Aword%7Coutlook)(%3F%3A%2F%7C%24)).*)%24&testString=%2Fword%2Fsignin
      {
        source: "/((?!(?:word|outlook)(?:/|$)).*)",
        headers: [{ key: "X-Frame-Options", value: "DENY" }, ...COMMON],
      },
      // The task panes: only Office may frame them.
      ...["/word", "/word/:path*", "/outlook", "/outlook/:path*"].map((source) => ({
        source,
        headers: [{ key: "Content-Security-Policy", value: `frame-ancestors ${OFFICE_FRAMES}` }, ...COMMON],
      })),
    ];
  },
};

export default nextConfig;
