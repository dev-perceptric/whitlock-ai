import type { StaticImageData } from "next/image";
import type { PropName } from "@/lib/hairline/props";
import assistant from "./photos/assistant.webp";
import injury from "./photos/injury.webp";
import tables from "./photos/tables.webp";
import workflows from "./photos/workflows.webp";

/** One of the people in the closing scene, and the object on their bench. */
export type Feature = { id: string; photo: StaticImageData; prop: PropName };

export const FEATURES: Feature[] = [
  { id: "assistant", photo: assistant, prop: "search" },
  { id: "tables", photo: tables, prop: "table" },
  { id: "workflows", photo: workflows, prop: "dominoes" },
  { id: "injury", photo: injury, prop: "records" },
];
