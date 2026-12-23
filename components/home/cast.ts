import type { StaticImageData } from "next/image";
import type { PropName } from "@/lib/hairline/props";
import brandeis from "./photos/brandeis.webp";
import darrow from "./photos/darrow.webp";
import holmes from "./photos/holmes.webp";
import langston from "./photos/langston.webp";
import lincoln from "./photos/lincoln.webp";
import lockwood from "./photos/lockwood.webp";

export type JobId = "ask" | "missing" | "timeline" | "demand" | "dates" | "playbook";

/** One person on the homepage: the job they stand for in Whitlock, and the true story behind it. */
export type CastMember = {
  id: JobId;
  photo: StaticImageData;
  prop: PropName;
  short: string;
  name: string;
  job: string;
  /** Ends the headline: "Get back the …" */
  phrase: string;
  title: string;
  text: string;
  story: string;
  source: { label: string; href: string };
  /** The photo at the Library of Congress. */
  photoHref: string;
};

export const CAST: CastMember[] = [
  {
    id: "playbook",
    photo: holmes,
    prop: "contract",
    short: "Holmes",
    name: "Oliver Wendell Holmes Jr.",
    job: "Checks the contract",
    phrase: "clauses to fix",
    title: "Your firm’s rules, checked line by line",
    text: "Write down once what your firm will accept in a contract. That list is called a playbook. Whitlock checks each contract against it, so you can see which clauses pass. For the ones that don’t, it suggests new wording.",
    story: "Before he joined the Supreme Court, he wrote The Common Law. Three of its lectures are about contracts alone.",
    source: { label: "Read the book", href: "https://www.gutenberg.org/ebooks/2449" },
    photoHref: "https://www.loc.gov/item/2016865195/",
  },
  {
    id: "missing",
    photo: darrow,
    prop: "gap",
    short: "Darrow",
    name: "Clarence Darrow",
    job: "Finds what’s missing",
    phrase: "records you’re missing",
    title: "Spot the records that never arrived",
    text: "A file often points to records nobody has asked for yet, like a referral with no visits after it. Whitlock lists each one with the reason, then drafts the request letters for you to check and send.",
    story: "At the Scopes trial in 1925, he called William Jennings Bryan from the other side to the stand, and questioned him for about two hours.",
    source: { label: "University of Minnesota Law Library", href: "https://lawlibrarycollections.umn.edu/scopes-exhibit-trial-summary-day-seven" },
    photoHref: "https://www.loc.gov/item/2016866453/",
  },
  {
    id: "timeline",
    photo: brandeis,
    prop: "books",
    short: "Brandeis",
    name: "Louis Brandeis",
    job: "Reads all of it",
    phrase: "medical timeline",
    title: "A stack of records becomes one timeline",
    text: "Whitlock reads the medical records and bills, then puts the visits in date order with the provider, the cost and the page. Breaks in care of more than 30 days stand out, so you can ask about them early.",
    story: "In 1908 he filed a brief with about two pages of legal argument and more than 100 pages of facts. Josephine Goldmark led the research, and he won.",
    source: { label: "University of Louisville", href: "https://law.louisville.edu/lawlibrary/special-collections/louis-d-brandeis-collection/writings-louis-d-brandeis/brandeis-brief" },
    photoHref: "https://www.loc.gov/item/2016857619/",
  },
  {
    id: "ask",
    photo: lincoln,
    prop: "hat",
    short: "Lincoln",
    name: "Abraham Lincoln",
    job: "Shows you the page",
    phrase: "page that proves it",
    title: "Ask a question and see the page",
    text: "Put the file in a Vault, which is a private folder for your matter, and ask it anything in plain English. Each answer links to the page it came from, so you can check it before you rely on it.",
    story: "In an 1858 murder trial, a witness said he saw the attack by moonlight. Lincoln opened an almanac to show how low the moon had been. He also kept important papers in his hat.",
    source: { label: "Lincoln Presidential Library", href: "https://presidentlincoln.illinois.gov/Blog/Posts/9/Abraham-Lincoln/2020/7/People-v-Armstrong/blog-post/" },
    photoHref: "https://www.loc.gov/item/96522529/",
  },
  {
    id: "demand",
    photo: langston,
    prop: "petition",
    short: "Langston",
    name: "John Mercer Langston",
    job: "Drafts the demand",
    phrase: "demand letter",
    title: "A demand letter that shows its sources",
    text: "Whitlock drafts the letter one section at a time from the facts in your file, and cites them as it goes. When something is missing, it leaves you a note to fill in, so the gaps are easy to see.",
    story: "He was the first dean of Howard University’s law school, and Senator Charles Sumner asked for his help drafting the civil rights bill that passed in 1875.",
    source: { label: "Encyclopedia Virginia", href: "https://encyclopediavirginia.org/entries/langston-john-mercer-1829-1897/" },
    photoHref: "https://www.loc.gov/item/2016712418/",
  },
  {
    id: "dates",
    photo: lockwood,
    prop: "tricycle",
    short: "Lockwood",
    name: "Belva Lockwood",
    job: "Keeps the dates",
    phrase: "dates that matter",
    title: "Dates that speak up early",
    text: "Enter the limitations date, the last day you can file suit, and your team gets a reminder 180, 90, 30 and 7 days before. Replies you’re waiting on sit in the same list, and in your own calendar.",
    story: "The Supreme Court turned her away in 1876, so she lobbied Congress and was admitted in 1879. She rode a tricycle to work around Washington.",
    source: { label: "National Archives", href: "https://www.archives.gov/publications/prologue/2005/spring/belva-lockwood-1" },
    photoHref: "https://www.loc.gov/item/97510763/",
  },
];

/** Lincoln opens, because he’s the one most people know. */
export const OPENS = CAST.findIndex((c) => c.id === "ask");
