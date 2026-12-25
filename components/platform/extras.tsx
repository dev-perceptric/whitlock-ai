import type { DemoName } from "@/components/demo/demos";
import type { PhotoName } from "@/components/home/gallery";
import type { PlatformSlug } from "@/lib/platform";

export type Show = { title: string; text: string; demo: DemoName };
export type Helped = { role: string; text: string; photo: PhotoName };
export type Extra = {
  /** More demos, after the page’s own. */
  shows: Show[];
  /** Who at the firm this helps. The photos are stock, so no one here is named or quoted. */
  people: [Helped, Helped, Helped];
};

export const EXTRAS: Record<PlatformSlug | "overview", Extra> = {
  overview: {
    shows: [],
    people: [
      { role: "Partners", text: "Read a concise answer, then open the documents that support it.", photo: "formal" },
      { role: "Associates", text: "Begin with a draft and give your time to the legal analysis.", photo: "typing" },
      { role: "Paralegals", text: "Keep records, dates and requests in good order, in one place.", photo: "laptops" },
    ],
  },

  "matter-intelligence": {
    shows: [
      { title: "See who knew what, and when", text: "Whitlock shows when each person learned a fact, with the document that supports it.", demo: "knew" },
    ],
    people: [
      { role: "Lawyers joining a matter", text: "Come to know the facts, the parties and the open issues.", photo: "listening" },
      { role: "Partners", text: "Find a clause during a client call and read it in context.", photo: "calling" },
      { role: "Paralegals", text: "Direct colleagues to the exact page they need.", photo: "paralegal" },
    ],
  },

  "document-review-matrix": {
    shows: [],
    people: [
      { role: "Associates", text: "Go directly to the unusual answers in due diligence.", photo: "focus" },
      { role: "Paralegals", text: "Verify the documents assigned to you and follow the team’s progress.", photo: "desk" },
      { role: "Partners", text: "Review the completed table in Excel, with its sources attached.", photo: "stone" },
    ],
  },

  "work-product-drafting": {
    shows: [
      { title: "Check case citations", text: "Whitlock looks up each case in a brief and marks those that need a lawyer’s attention.", demo: "cites" },
      { title: "Manage the closing", text: "See what a purchase agreement requires, and what is still open.", demo: "closing" },
    ],
    people: [
      { role: "Associates", text: "Have a first draft in hand early in the process.", photo: "plants" },
      { role: "Partners", text: "Revise the wording directly, with the original preserved.", photo: "steps" },
      { role: "Legal assistants", text: "Apply court formatting without setting it by hand.", photo: "thinking" },
    ],
  },

  "practice-workflows": {
    shows: [
      { title: "Create your own workflow", text: "Describe the task in plain English. Whitlock suggests the steps, and you save them for your firm.", demo: "build" },
    ],
    people: [
      { role: "Practice leads", text: "Record the firm’s preferred approach and share it with the team.", photo: "lookout" },
      { role: "Junior lawyers", text: "See each step, and the result it produced.", photo: "red" },
      { role: "Managing partners", text: "Hold recurring work to a consistent standard.", photo: "citing" },
    ],
  },

  "redlining-and-matter-email": {
    shows: [
      { title: "Save email to the matter", text: "Save a message and its attachments to the matter, directly from Outlook.", demo: "email" },
    ],
    people: [
      { role: "Contract lawyers", text: "Review the issues beside the document, with the reason for each edit.", photo: "laptops" },
      { role: "Partners", text: "Understand a long email thread and prepare a considered reply.", photo: "street" },
      { role: "Legal assistants", text: "File each message and its attachments to the correct matter.", photo: "answering" },
    ],
  },

  "medical-chronologies": {
    shows: [
      { title: "Find missing records", text: "Whitlock lists the records the file refers to but does not contain, and drafts the request letters.", demo: "records" },
    ],
    people: [
      { role: "Paralegals", text: "Begin with a dated list, complete with page references.", photo: "laptops" },
      { role: "Case managers", text: "Know which records are outstanding, provider by provider.", photo: "desk" },
      { role: "Trial lawyers", text: "Identify gaps in care before the insurer raises them.", photo: "stone" },
    ],
  },

  "medical-specials": {
    shows: [],
    people: [
      { role: "Paralegals", text: "Total the bills without entering each charge by hand.", photo: "typing" },
      { role: "Lawyers", text: "Support every figure in the demand with a source.", photo: "stone" },
      { role: "Office managers", text: "See which bills have not yet been received.", photo: "administrator" },
    ],
  },

  "settlement-demands": {
    shows: [],
    people: [
      { role: "Injury lawyers", text: "Give your attention to strategy and valuation, with the facts in order.", photo: "citing" },
      { role: "Associates", text: "Draft, verify and submit each section for approval.", photo: "thinking" },
      { role: "Paralegals", text: "Complete the details marked for confirmation.", photo: "red" },
    ],
  },
};
