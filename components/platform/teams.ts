import type { DemoName } from "@/components/demo/demos";
import type { TeamSlug } from "@/lib/teams";
import { PRIVATE, type LearnBrief } from "./brief";

/** `demos` are the jobs to pick from at the top of the page. */
type TeamBrief = LearnBrief & { demos: { name: string; icon: "ListChecks" | "Table2" | "AlarmClock" | "Search" | "FilePen" | "Layers"; demo: DemoName }[] };

export const TEAM_CONTENT: Record<TeamSlug, TeamBrief> = {
  "in-house": {
    title: "AI for in-house legal teams · Whitlock",
    description: "Whitlock helps in-house legal teams review incoming contracts, compare vendor terms and track renewal dates.",
    h1: "Review every incoming contract to your own standards",
    lede: "Whitlock checks each incoming contract against your playbook, writes the edits and keeps track of renewals.",
    demos: [
      { name: "Review an NDA", icon: "ListChecks", demo: "nda" },
      { name: "Compare vendors", icon: "Table2", demo: "tables" },
      { name: "Track key dates", icon: "AlarmClock", demo: "dates" },
    ],
    doesTitle: "For the team everyone sends contracts to",
    does: [
      { clip: "redline", title: "Their contract, checked against your rules", text: "Whitlock finds the clauses that break your playbook and rewrites them as tracked changes. The clauses that already pass are marked, so you can skip them." },
      { clip: "nda-steps", title: "NDAs, handled the same way every time", text: "Save your review as a workflow and run it on each new NDA. Anyone on the team gets the review you would have done." },
      { clip: "reminder-supply", title: "A reminder before each renewal", text: "Whitlock reads the renewal and notice dates in the contracts you track. Your team is reminded 90, 30 and 7 days ahead." },
    ],
    steps: "From incoming contract to approved terms in three steps",
    how: [
      { title: "Import your playbook", text: "Use the guide you already have, or write the rules in plain English." },
      { title: "Add the contract", text: "Whitlock compares each clause with your rules." },
      { title: "Send back the redline", text: "Accept the edits in Word and return the draft." },
    ],
    faq: [
      { q: "Is Whitlock suitable for a company legal department?", a: "Yes. The app was designed for law firms, so some screens refer to “your firm”. The features are the same." },
      { q: "Can we share work with outside counsel?", a: "Yes. Invite them to a Space. They see only what you share there, and they do not need a paid seat." },
      { q: "Is company information kept private?", a: "Yes. You choose who can open each matter, and your content is not used to train AI models." },
    ],
    closing: "Try Whitlock with your team",
    learn: ["redlining-and-matter-email", "nda-review", "document-review-matrix"],
  },

  "law-firms": {
    title: "AI for law firms of every practice · Whitlock",
    description: "Whitlock helps law firms search matter files, prepare first drafts and keep each client’s information separate.",
    h1: "Give every lawyer a first draft with real sources",
    lede: "Whitlock reads the matter, answers questions and drafts the work. Your lawyers open the source and check it.",
    demos: [
      { name: "Search a matter", icon: "Search", demo: "search" },
      { name: "Draft a document", icon: "FilePen", demo: "drafting" },
      { name: "Review a data room", icon: "Layers", demo: "diligence" },
    ],
    doesTitle: "From the matter file to the finished draft",
    does: [
      { clip: "ask", title: "Ask the matter anything", text: "What happens if we miss the renewal date? Whitlock answers from the files and opens the page that proves it." },
      { clip: "draft", title: "Start from a draft, with its sources", text: "Whitlock writes from the facts in the matter. Open the testimony or the report behind a fact as you edit, then finish in Word." },
      { clip: "wall", title: "Ethical walls that hold", text: "Block anyone from a matter, including the firm’s administrators. They cannot open the files or find them in a search." },
    ],
    steps: "From matter file to verified work in three steps",
    how: [
      { title: "Open a matter", text: "Upload the files and choose who can see them." },
      { title: "Give Whitlock the work", text: "Ask a question, compare the contracts or request a draft." },
      { title: "Check and finish", text: "Open the sources, edit the draft and download it for Word." },
    ],
    faq: [
      { q: "Can we share work with clients?", a: "Yes. Invite a client to a Space. They see only what you share there, and they do not need a paid seat." },
      { q: "Can Whitlock follow our firm’s own standards?", a: "Yes. Import your playbook and approved clauses, and save workflows that follow your firm’s process." },
      PRIVATE,
    ],
    learn: ["matter-intelligence", "work-product-drafting", "practice-workflows"],
  },
};
