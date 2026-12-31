import type { UseSlug } from "@/lib/use-cases";
import { PRIVATE, type Brief } from "./brief";

export const CASE_CONTENT: Record<UseSlug, Brief> = {
  "nda-review": {
    title: "AI NDA review for law firms and legal teams · Whitlock",
    description: "Whitlock reads an NDA, explains the risks and suggests better wording that you can apply in Word.",
    h1: "NDA review",
    lede: "Whitlock reads the NDA, explains why each risk matters and suggests wording that you can apply in Word.",
    does: [
      { clip: "redline-nda", title: "Review the risky terms", text: "Each risk is explained, with suggested wording you can apply in Word." },
      { clip: "nda-table", title: "Compare many NDAs", text: "See how the terms differ across all your NDAs in one table." },
      { clip: "nda-steps", title: "Use your own standards", text: "Save your firm’s review steps and apply them to each new NDA." },
    ],
    steps: "From NDA to tracked changes in three steps",
    how: [
      { title: "Add the NDA", text: "Upload the file or paste the text." },
      { title: "Review the risks", text: "The most serious ones are listed first." },
      { title: "Accept the edits", text: "Keep the wording you agree with and return the draft." },
    ],
    faq: [
      { q: "Can Whitlock use our own NDA standards?", a: "Yes. In Word, it can review an NDA against your firm’s playbook." },
      { q: "Does it work for one-way and mutual NDAs?", a: "Yes. Both are supported." },
      PRIVATE,
    ],
  },

  "purchase-agreement-review": {
    title: "AI purchase agreement review for buyers · Whitlock",
    description: "Whitlock summarizes a purchase agreement and lists the main issues for the buyer, with suggested changes.",
    h1: "Purchase agreement review",
    lede: "Whitlock summarizes the deal and sets out the main issues for the buyer, the most important first, with suggested changes.",
    does: [
      { clip: "terms", title: "See the deal in one table", text: "Price, escrow and closing conditions, each with its section." },
      { clip: "redline-purchase", title: "Suggest changes in Word", text: "Apply suggested changes in Word, with the reason beside each one." },
      { clip: "closing", title: "Track what is left to close", text: "Keep consents, certificates and payments on one checklist." },
    ],
    steps: "From first draft to response in three steps",
    how: [
      { title: "Add the agreement", text: "Upload the latest draft." },
      { title: "Review the issues", text: "The most important ones are listed first." },
      { title: "Prepare your response", text: "Edit the suggested changes for your client." },
    ],
    faq: [
      { q: "Can Whitlock review for the seller?", a: "Yes. Change the instructions to name the seller and save that version." },
      { q: "Does it work for stock and asset purchases?", a: "Yes. Both are supported." },
      { q: "Does it replace a lawyer’s review?", a: "No. It gives the lawyer a first review to check against the agreement." },
    ],
  },

  "change-of-control-review": {
    title: "AI change-of-control review for M&A · Whitlock",
    description: "Whitlock reads the contracts in a deal and shows which ones need consent before closing.",
    h1: "Change-of-control review",
    lede: "Whitlock reads the contracts in a deal and shows which ones need consent before closing, with the clause behind each result.",
    does: [
      { clip: "consent", title: "Find who must consent", text: "Each contract is marked as consent needed, not needed or unclear." },
      { clip: "consent-track", title: "Track each consent", text: "Record when each consent is requested and received." },
      { clip: "consent-verify", title: "Share the review", text: "Assign contracts to your team and see what has been checked." },
    ],
    steps: "From data room to consent list in three steps",
    how: [
      { title: "Add the contracts", text: "Upload them with their amendments." },
      { title: "Review the results", text: "Read the clause behind each result." },
      { title: "Request the consents", text: "Start with the most important contracts." },
    ],
    faq: [
      { q: "What is a change of control?", a: "It is usually a sale of most of a company’s shares, a merger or a change of board. Each contract sets its own definition." },
      { q: "Will Whitlock find every clause?", a: "No automated review is complete. Read the key contracts in full before you rely on the result." },
      PRIVATE,
    ],
  },

  "diligence-issues-lists": {
    title: "AI due diligence review for law firms · Whitlock",
    description: "Whitlock reads a data room, ranks the issues by risk and lists the documents that appear to be missing.",
    h1: "Due diligence",
    lede: "Whitlock reads the data room, ranks the issues by risk and lists what appears to be missing, so your team knows where to begin.",
    does: [
      { clip: "risk", title: "Rank the issues by risk", text: "See the most serious issues first, each with a suggested action." },
      { clip: "consent", title: "Find required consents", text: "See which contracts need consent before the deal can close." },
      { clip: "wall-deal", title: "Limit access to the deal team", text: "Choose who can open the data room and block anyone with a conflict." },
    ],
    steps: "From data room to issues list in three steps",
    how: [
      { title: "Add the data room", text: "Upload a folder or a zip file." },
      { title: "Set the priorities", text: "Describe what matters most to the client." },
      { title: "Review the issues", text: "Start with the high-risk items." },
    ],
    faq: [
      { q: "How does Whitlock rank risk?", a: "It uses its own assessment and the priorities you describe. A lawyer should confirm each rating." },
      { q: "Can several people work on the review?", a: "Yes. You can assign documents, add comments and mark each one as checked." },
      { q: "Can we export the list?", a: "Yes. You can download it as a Word document." },
    ],
  },

  "deposition-digests": {
    title: "AI deposition summaries with page and line · Whitlock",
    description: "Whitlock summarizes a deposition by topic and lists the key admissions, with page and line references.",
    h1: "Deposition summaries",
    lede: "Whitlock summarizes the testimony by topic and lists the key admissions, with the page and line for a lawyer to check.",
    does: [
      { clip: "depo", title: "Find the key admissions", text: "Read each one in the witness’s own words, with its page and line." },
      { clip: "conflict", title: "Find conflicting accounts", text: "Compare the testimony with the other documents in the case." },
      { clip: "draft", title: "Use it in a motion", text: "Turn the testimony into a draft in court format." },
    ],
    steps: "From transcript to summary in three steps",
    how: [
      { title: "Add the transcript", text: "Upload a version with page and line numbers." },
      { title: "Read the summary", text: "See the testimony by topic, then the admissions." },
      { title: "Plan the follow-up", text: "Use the suggested questions for the next step." },
    ],
    faq: [
      { q: "Can Whitlock read a full-day transcript?", a: "In most cases, yes. A very long transcript can be split by volume." },
      { q: "Will it find every inconsistency?", a: "No. It points out many of them, but the lawyer still assesses the witness." },
      PRIVATE,
    ],
  },

  "case-chronologies": {
    title: "AI case chronologies for litigation · Whitlock",
    description: "Whitlock puts the events from all your case documents in one timeline and shows where the documents disagree.",
    h1: "Case chronologies",
    lede: "Whitlock sets the events from your case documents in one timeline and shows where the documents disagree.",
    does: [
      { clip: "timeline", title: "See events in order", text: "Emails, reports and testimony are combined in one timeline." },
      { clip: "conflict", title: "See where documents disagree", text: "Conflicting dates and accounts are listed for you to resolve." },
      { clip: "wall-case", title: "Keep it within the case team", text: "Choose who can open the chronology and the files behind it." },
    ],
    steps: "From case file to timeline in three steps",
    how: [
      { title: "Add the documents", text: "Upload emails, reports and testimony." },
      { title: "Review the timeline", text: "Open the source behind each event." },
      { title: "Resolve the conflicts", text: "Decide which account is correct." },
    ],
    faq: [
      { q: "Can we update the chronology?", a: "Yes. Edit it yourself, or run it again when you add documents." },
      { q: "Can we share it outside the firm?", a: "Yes. Download it as a Word document, and check it for privileged content first." },
      PRIVATE,
    ],
  },

  "discovery-responses": {
    title: "AI discovery responses and objections · Whitlock",
    description: "Whitlock drafts a response to each discovery request, suggests objections and marks what the client must confirm.",
    h1: "Discovery responses",
    lede: "Whitlock drafts a response to each request, suggests objections and marks what the client must confirm. The lawyer decides what to serve.",
    does: [
      { clip: "objection", title: "Draft every response", text: "Each request gets a draft, with suggested objections and the reasons for them." },
      { clip: "court-response", title: "Format it for court", text: "Get a Word document in court format. You add the date and signature." },
      { clip: "wall-privilege", title: "Protect privileged files", text: "Only the people you choose can open them." },
    ],
    steps: "From requests to draft responses in three steps",
    how: [
      { title: "Add the requests", text: "Include a summary of your client’s position." },
      { title: "Review each response", text: "Edit the drafts and remove what does not apply." },
      { title: "Confirm with the client", text: "Send the client one list of open questions." },
    ],
    faq: [
      { q: "Which requests does it support?", a: "Interrogatories, requests for production and requests for admission." },
      { q: "Does Whitlock work out the deadline?", a: "No. A lawyer should confirm the deadline under the court’s rules." },
      { q: "Does Whitlock file or serve the responses?", a: "No. The lawyer or the client signs and serves them." },
    ],
  },

  "lease-abstracts": {
    title: "AI lease abstraction for commercial leases · Whitlock",
    description: "Whitlock summarizes a commercial lease on one page, including rent, key dates, repairs and unusual clauses.",
    h1: "Lease abstracts",
    lede: "Whitlock summarizes a commercial lease on one page, including rent, key dates and unusual clauses, with section numbers for reference.",
    does: [
      { clip: "abstract", title: "See the key terms", text: "Rent, options and repairs, each with its section in the lease." },
      { clip: "reminder", title: "Get date reminders", text: "Your team is reminded before renewal and notice dates." },
      { clip: "table", title: "Compare every lease", text: "Ask the same questions of a whole portfolio in one table." },
    ],
    steps: "From lease to abstract in three steps",
    how: [
      { title: "Add the lease", text: "Include any amendments." },
      { title: "Review the summary", text: "Check the rent and dates against the lease." },
      { title: "Share the result", text: "Download it as a Word document." },
    ],
    faq: [
      { q: "Can Whitlock summarize a large portfolio?", a: "Yes. A review table reads each lease separately and puts the answers side by side." },
      { q: "Can we use our own format?", a: "Yes. Choose the terms you want, then save the format for your firm." },
      PRIVATE,
    ],
  },

  "employment-agreement-review": {
    title: "AI employment agreement review by state · Whitlock",
    description: "Whitlock reviews an employment agreement, marks terms that may not be enforceable in the state and suggests changes.",
    h1: "Employment agreement review",
    lede: "Whitlock marks the terms that may not be enforceable where the employee works and suggests changes for a lawyer to confirm.",
    does: [
      { clip: "flags", title: "Check the terms by state", text: "Tell Whitlock where the employee works, and it marks terms of concern." },
      { clip: "redline-employment", title: "Suggest better wording", text: "Apply the changes you accept in Word as tracked changes." },
      { clip: "wall-pay", title: "Keep pay details private", text: "Choose who can open the agreement." },
    ],
    steps: "From agreement to suggested changes in three steps",
    how: [
      { title: "Add the agreement", text: "Upload it with any side letters." },
      { title: "Enter the location", text: "Name the state or country where the employee works." },
      { title: "Review the terms", text: "Confirm each marked term against current law." },
    ],
    faq: [
      { q: "Is the legal information current?", a: "It may not be. Employment law changes often, so points of law are marked for a lawyer to confirm." },
      { q: "Can several agreements be compared?", a: "Yes. A review table shows how their terms differ." },
      PRIVATE,
    ],
  },

  "severance-review": {
    title: "AI severance agreement review · Whitlock",
    description: "Whitlock reviews a severance offer, lists the main concerns for the employee and drafts a reply to the employer.",
    h1: "Severance agreement review",
    lede: "Whitlock reviews the offer, lists the main concerns for the employee and drafts a reply that you edit and send.",
    does: [
      { clip: "reply", title: "Draft the reply", text: "Start from a short email that asks for the most important changes." },
      { clip: "severance-steps", title: "Review for either side", text: "Change the steps to represent the employer and save that version." },
      { clip: "wall-severance", title: "Keep the matter private", text: "Choose who can open the file." },
    ],
    steps: "From offer to reply in three steps",
    how: [
      { title: "Add the agreement", text: "Upload the offer from the employer." },
      { title: "Review the concerns", text: "See the payment, release and deadlines." },
      { title: "Send the reply", text: "Edit the draft and send it yourself." },
    ],
    faq: [
      { q: "Does Whitlock decide whether an offer is fair?", a: "No. It points out missing and one-sided terms. The lawyer makes the assessment." },
      { q: "Does Whitlock send the reply?", a: "No. You edit the draft and send it yourself." },
      PRIVATE,
    ],
  },
};

/** The page that leads to all of them. */
export const CASES_OVERVIEW: Brief = {
  title: "AI use cases for law firms · Whitlock",
  description: "See how Whitlock handles NDA review, due diligence, deposition summaries, discovery responses, leases and more.",
  h1: "Use cases for legal teams",
  lede: "Choose a task to see what Whitlock prepares, and what your lawyers review.",
  steps: "From documents to finished work in three steps",
  how: [
    { title: "Add your documents", text: "Upload the files for the matter." },
    { title: "Choose a task", text: "Pick one of the ready-made workflows." },
    { title: "Review the result", text: "Edit it and download the finished document." },
  ],
  faq: [
    { q: "What if our task is not listed?", a: "Describe the task in plain English, and Whitlock suggests the steps for you to review and save." },
    { q: "Do workflows cost extra?", a: "No. They are included in every plan." },
    { q: "Can we send results straight to a client?", a: "No. Each result is a first draft that a lawyer should check first." },
  ],
};
