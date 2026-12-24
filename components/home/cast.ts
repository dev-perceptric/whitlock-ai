import type { StaticImageData } from "next/image";
import type { PropName } from "@/lib/hairline/props";
import { TEMPLATES } from "@/lib/templates";
import assistant from "./photos/assistant.webp";
import injury from "./photos/injury.webp";
import tables from "./photos/tables.webp";
import workflows from "./photos/workflows.webp";

export type FeatureId = "assistant" | "tables" | "workflows" | "injury";

/** One of the four things the homepage leads with, and the person at the bench who shows it. */
export type Feature = {
  id: FeatureId;
  photo: StaticImageData;
  prop: PropName;
  name: string;
  job: string;
  /** Ends the headline: "Get back the …" */
  phrase: string;
  title: string;
  text: string;
  /** Something the reader should know before they try it. */
  care?: string;
};

export const FEATURES: Feature[] = [
  {
    id: "assistant",
    photo: assistant,
    prop: "search",
    name: "Assistant",
    job: "Answers with the page",
    phrase: "page that proves it",
    title: "Ask a question and see the page",
    text: "Put your files in a Vault, which is a private folder for your matter, and ask in plain English. Whitlock answers and opens the page it read.",
  },
  {
    id: "tables",
    photo: tables,
    prop: "table",
    name: "Review tables",
    job: "Compares every file",
    phrase: "table of answers",
    title: "Ask every file the same question",
    text: "Say you have 40 leases and need to know which ones let the landlord walk away. Add that question as a column, and Whitlock fills in the table. You can take it into Excel too.",
  },
  {
    id: "workflows",
    photo: workflows,
    prop: "dominoes",
    name: "Workflows",
    job: "Runs the steps for you",
    phrase: "first draft",
    title: "Set up the steps once, then reuse them",
    text: `Some jobs go the same way each time, like checking an NDA. A workflow saves the steps, so you can run them again on the next file. Start with one of our ${TEMPLATES.length}, or build your own.`,
  },
  {
    id: "injury",
    photo: injury,
    prop: "records",
    name: "Injury cases",
    job: "Turns records into a demand",
    phrase: "demand letter",
    title: "From medical records to a demand letter",
    text: "Whitlock sorts records and bills into one timeline and points out what never arrived. When your file is ready, it drafts the demand letter and shows its sources.",
    care: "Please use made-up records for now. We’re still putting the medical privacy agreements in place.",
  },
];
