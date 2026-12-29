import localFont from "next/font/local";

const hostGrotesk = localFont({ src: "./fonts/host-grotesk.woff2", weight: "300 800", variable: "--host-grotesk", display: "swap" });
/** The labels beside the large figures. */
const newsreader = localFont({ src: "./fonts/newsreader.woff2", weight: "200 800", variable: "--newsreader", display: "swap", preload: false });

/** The class that turns on the look of the homepage and the Platform pages. */
export const HOME_CLASS = `home ${hostGrotesk.variable} ${newsreader.variable}`;
