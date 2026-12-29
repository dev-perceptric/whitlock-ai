import localFont from "next/font/local";

/** Only the Whitlock name in the header and footer. */
const besley = localFont({ src: "./fonts/besley.woff2", weight: "400 900", variable: "--besley", display: "swap" });
const hostGrotesk = localFont({ src: "./fonts/host-grotesk.woff2", weight: "300 800", variable: "--host-grotesk", display: "swap" });
/** The labels beside the large figures. */
const newsreader = localFont({ src: "./fonts/newsreader.woff2", weight: "200 800", variable: "--newsreader", display: "swap", preload: false });

/** The class that turns on the look of the homepage and the Platform pages. */
export const HOME_CLASS = `home ${besley.variable} ${hostGrotesk.variable} ${newsreader.variable}`;
