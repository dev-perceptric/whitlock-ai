import localFont from "next/font/local";

const besley = localFont({ src: "./fonts/besley.woff2", weight: "400 900", variable: "--besley", display: "swap" });
const publicSans = localFont({ src: "./fonts/public-sans.woff2", weight: "100 900", variable: "--public-sans", display: "swap" });

/** The class that turns on the look of the homepage and the Platform pages. */
export const HOME_CLASS = `home ${besley.variable} ${publicSans.variable}`;
