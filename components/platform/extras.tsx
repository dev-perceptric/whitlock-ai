import type { PhotoName } from "@/components/home/gallery";
import type { PlatformSlug } from "@/lib/platform";
import { MORE_SAMPLES, type Sample } from "./samples";

export type Show = { title: string; text: string; sample: Sample };
export type Helped = { role: string; text: string; photo: PhotoName };
export type Extra = {
  /** More pictures, after the page's own. */
  shows: Show[];
  /** Who at the firm this helps. The photos are stock, so no one here is named or quoted. */
  people: [Helped, Helped, Helped];
};

export const EXTRAS: Record<PlatformSlug | "overview", Extra> = {
  overview: {
    shows: [],
    people: [
      { role: "Partners", text: "Review concise answers and open the supporting documents.", photo: "formal" },
      { role: "Associates", text: "Begin with a draft and focus on legal analysis.", photo: "typing" },
      { role: "Paralegals", text: "Manage records, dates and requests in one place.", photo: "laptops" },
    ],
  },

  "matter-intelligence": {
    shows: [
      { title: "Trace who knew what", text: "See when each person learned a fact, with the document that shows it.", sample: MORE_SAMPLES.knew },
    ],
    people: [
      { role: "Lawyers joining a matter", text: "Understand the facts, the parties and the open issues.", photo: "listening" },
      { role: "Partners", text: "Locate a clause during a client call and view it in context.", photo: "calling" },
      { role: "Paralegals", text: "Direct colleagues to the exact page of a document.", photo: "paralegal" },
    ],
  },

  "document-review-matrix": {
    shows: [],
    people: [
      { role: "Associates", text: "Prioritize unusual answers during due diligence.", photo: "focus" },
      { role: "Paralegals", text: "Verify assigned documents and monitor progress.", photo: "desk" },
      { role: "Partners", text: "Review the completed table in Excel with its sources.", photo: "stone" },
    ],
  },

  "work-product-drafting": {
    shows: [
      { title: "Check case citations", text: "Whitlock looks up each case in a brief and marks the ones that need attention.", sample: MORE_SAMPLES.cites },
      { title: "Manage the closing", text: "See what a purchase agreement requires, and what is still open.", sample: MORE_SAMPLES.closing },
    ],
    people: [
      { role: "Associates", text: "Prepare a first draft early in the process.", photo: "plants" },
      { role: "Partners", text: "Revise the wording directly and retain the original.", photo: "steps" },
      { role: "Legal assistants", text: "Apply court formatting without manual layout.", photo: "thinking" },
    ],
  },

  "practice-workflows": {
    shows: [
      { title: "Create your own workflow", text: "Describe the task in plain English. Whitlock suggests the steps, and you save them for your firm.", sample: MORE_SAMPLES.build },
    ],
    people: [
      { role: "Practice leads", text: "Record the firm’s preferred approach and share it.", photo: "lookout" },
      { role: "Junior lawyers", text: "Review each step and its result.", photo: "red" },
      { role: "Managing partners", text: "Maintain consistent standards across the firm.", photo: "citing" },
    ],
  },

  "redlining-and-matter-email": {
    shows: [
      { title: "Save email to the matter", text: "Save a message and its attachments to the matter, directly from Outlook.", sample: MORE_SAMPLES.email },
    ],
    people: [
      { role: "Contract lawyers", text: "Review issues beside the document, with reasons for each edit.", photo: "laptops" },
      { role: "Partners", text: "Review long email threads and prepare a reply.", photo: "street" },
      { role: "Legal assistants", text: "File messages and attachments to the correct matter.", photo: "answering" },
    ],
  },

  "medical-chronologies": {
    shows: [
      { title: "Find missing records", text: "Whitlock lists the records the file refers to but does not contain, and drafts the request letters.", sample: MORE_SAMPLES.records },
    ],
    people: [
      { role: "Paralegals", text: "Begin with a dated list that includes page references.", photo: "laptops" },
      { role: "Case managers", text: "Monitor outstanding records by provider.", photo: "desk" },
      { role: "Trial lawyers", text: "Identify gaps in care before they are raised by the insurer.", photo: "stone" },
    ],
  },

  "medical-specials": {
    shows: [],
    people: [
      { role: "Paralegals", text: "Total bills without entering each charge manually.", photo: "typing" },
      { role: "Lawyers", text: "Support every figure in the demand with a source.", photo: "stone" },
      { role: "Office managers", text: "Identify bills that have not been received.", photo: "administrator" },
    ],
  },

  "settlement-demands": {
    shows: [],
    people: [
      { role: "Injury lawyers", text: "Focus on strategy and valuation, with the facts organized.", photo: "citing" },
      { role: "Associates", text: "Draft, verify and submit each section for approval.", photo: "thinking" },
      { role: "Paralegals", text: "Complete the details marked for confirmation.", photo: "red" },
    ],
  },
};
