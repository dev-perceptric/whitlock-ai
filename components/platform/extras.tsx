import type { DemoName } from "@/components/demo/demos";
import type { PlatformSlug } from "@/lib/platform";

export type Show = { title: string; text: string; demo: DemoName };
export type Extra = {
  /** More demos, after the page’s own. */
  shows: Show[];
};

export const EXTRAS: Record<PlatformSlug, Extra> = {
  "matter-intelligence": {
    shows: [
      { title: "See who knew what, and when", text: "Whitlock shows when each person learned a fact, with the document that supports it.", demo: "knew" },
    ],
  },

  "document-review-matrix": {
    shows: [],
  },

  "work-product-drafting": {
    shows: [
      { title: "Check case citations", text: "Whitlock looks up each case in a brief and marks those that need a lawyer’s attention.", demo: "cites" },
      { title: "Manage the closing", text: "See what a purchase agreement requires, and what is still open.", demo: "closing" },
    ],
  },

  "practice-workflows": {
    shows: [
      { title: "Create your own workflow", text: "Describe the task in plain English. Whitlock suggests the steps, and you save them for your firm.", demo: "build" },
    ],
  },

  "redlining-and-matter-email": {
    shows: [
      { title: "Save email to the matter", text: "Save a message and its attachments to the matter, directly from Outlook.", demo: "email" },
    ],
  },

  "medical-chronologies": {
    shows: [
      { title: "Find missing records", text: "Whitlock lists the records the file refers to but does not contain, and drafts the request letters.", demo: "records" },
    ],
  },

  "medical-specials": {
    shows: [],
  },

  "settlement-demands": {
    shows: [],
  },
};
