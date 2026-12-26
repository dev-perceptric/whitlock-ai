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
      // Everything except the Word task pane: never shown in a frame.
      // Path pattern: matches "/chat" and "/wordsmith"; skips "/word" and "/word/signin".
      // https://regex101.com/?regex=%5E%2F((%3F!word(%3F%3A%2F%7C%24)).*)%24&testString=%2Fword%2Fsignin
      {
        source: "/((?!word(?:/|$)).*)",
        headers: [{ key: "X-Frame-Options", value: "DENY" }, ...COMMON],
      },
      // The Word task pane: only Office may frame it.
      {
        source: "/word/:path*",
        headers: [{ key: "Content-Security-Policy", value: `frame-ancestors ${OFFICE_FRAMES}` }, ...COMMON],
      },
      {
        source: "/word",
        headers: [{ key: "Content-Security-Policy", value: `frame-ancestors ${OFFICE_FRAMES}` }, ...COMMON],
      },
    ];
  },
};

export default nextConfig;
