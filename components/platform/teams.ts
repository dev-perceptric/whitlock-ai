import type { DemoName } from "@/components/demo/demos";
import type { TeamSlug } from "@/lib/teams";
import { PRIVATE, type LearnBrief } from "./brief";

/** `demos` are the jobs to pick from at the top of the page. */
type TeamBrief = LearnBrief & { demos: { name: string; icon: "ListChecks" | "Table2" | "AlarmClock" | "Search" | "FilePen" | "Layers"; demo: DemoName }[] };

export const TEAM_CONTENT: Record<TeamSlug, TeamBrief> = {
  "in-house": {
    title: "AI for in-house legal teams · Whitlock",
    description: "Whitlock helps in-house legal teams review incoming contracts, compare vendor terms and track renewal dates.",
    h1: "AI for in-house legal teams",
    lede: "Your team sets the company’s standards. Whitlock checks incoming contracts against them and suggests the changes.",
    demos: [
      { name: "Review an NDA", icon: "ListChecks", demo: "nda" },
      { name: "Compare vendors", icon: "Table2", demo: "tables" },
      { name: "Track key dates", icon: "AlarmClock", demo: "dates" },
    ],
    does: [
      { clip: "redline", title: "Review incoming contracts", text: "Suggested wording appears in Word as tracked changes, for you to accept or reject." },
      { clip: "nda-steps", title: "Handle routine requests", text: "Set out the steps once, then apply them each time the business sends a request." },
      { clip: "reminder-supply", title: "Track renewal dates", text: "Your team is reminded 90, 30 and 7 days before the dates in the contracts you track." },
    ],
    steps: "From incoming contract to approved terms in three steps",
    how: [
      { title: "Add your standards", text: "Import the guide your team already uses." },
      { title: "Add the contract", text: "Whitlock compares each clause with your standards." },
      { title: "Approve the changes", text: "Accept or reject each suggested edit." },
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
    h1: "AI for law firms",
    lede: "Whitlock searches the matter, prepares the first draft and shows the source, so that your lawyers can verify the work.",
    demos: [
      { name: "Search a matter", icon: "Search", demo: "search" },
      { name: "Draft a document", icon: "FilePen", demo: "drafting" },
      { name: "Review a data room", icon: "Layers", demo: "diligence" },
    ],
    does: [
      { clip: "ask", title: "Search matter files", text: "Ask a question as you would ask a colleague, and open the source of each point." },
      { clip: "draft", title: "Prepare first drafts", text: "Begin with a draft built from the matter, then revise it and download it for Word." },
      { clip: "wall", title: "Keep matters separate", text: "Close a matter to anyone in the firm, including administrators." },
    ],
    steps: "From matter file to verified work in three steps",
    how: [
      { title: "Open a matter", text: "Upload the files and choose who can see them." },
      { title: "Give the task", text: "Ask a question, compare terms or request a draft." },
      { title: "Verify the work", text: "Check each point against its source." },
    ],
    faq: [
      { q: "Can we share work with clients?", a: "Yes. Invite a client to a Space. They see only what you share there, and they do not need a paid seat." },
      { q: "Can Whitlock follow our firm’s own standards?", a: "Yes. Import your playbook and approved clauses, and save workflows that follow your firm’s process." },
      PRIVATE,
    ],
    learn: ["matter-intelligence", "work-product-drafting", "practice-workflows"],
  },
};
