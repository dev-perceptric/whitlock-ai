import type { UseSlug } from "@/lib/use-cases";
import { PRIVATE, type Brief } from "./brief";

export const CASE_CONTENT: Record<UseSlug, Brief> = {
  "nda-review": {
    title: "AI NDA review for law firms and legal teams · Whitlock",
    description: "Whitlock reads an NDA, explains the risks and suggests better wording that you can apply in Word.",
    h1: "Review an NDA and send back tracked changes",
    lede: "Whitlock reads the NDA, ranks the risks and writes better wording for each one. You accept the edits in Word.",
    doesTitle: "From their draft to your redline",
    does: [
      { clip: "redline-nda", title: "Every risky clause comes with a fix", text: "Whitlock explains what is wrong with the clause and writes the replacement. In Word, it goes in as a tracked change you can accept or reject." },
      { clip: "nda-table", title: "See the terms of every NDA you have signed", text: "Which ones last forever? Which ones cover oral disclosures? Ask once and read the answer for every NDA in one table." },
      { clip: "nda-steps", title: "Your review, the same way each time", text: "Save the steps your firm follows and run them on each new NDA. Everyone on the team starts from the same review." },
    ],
    steps: "From NDA to tracked changes in three steps",
    how: [
      { title: "Add the NDA", text: "Upload the file or paste the text. One-way and mutual NDAs both work." },
      { title: "Read the risks", text: "The most serious come first, each with the reason it matters." },
      { title: "Accept the edits", text: "Keep the changes you agree with and send back the redline." },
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
    h1: "Review a purchase agreement and see what to push back on",
    lede: "Whitlock sets out the deal terms, ranks the issues for the buyer and suggests the wording for your response.",
    doesTitle: "From their first draft to your response",
    does: [
      { clip: "terms", title: "The whole deal on one page", text: "Price, escrow, caps and closing conditions, each with its section number. If a term is missing from the agreement, Whitlock says so." },
      { clip: "redline-purchase", title: "Pushback, already written", text: "Each issue comes with suggested wording and the reason for it. Apply the changes in Word and edit them for your client." },
      { clip: "closing", title: "Nothing forgotten before closing", text: "Whitlock reads the agreement and lists each document, consent and payment it requires. Mark items as requested, received or done as you go." },
    ],
    steps: "From first draft to response in three steps",
    how: [
      { title: "Add the agreement", text: "Upload the latest draft of a stock or asset purchase." },
      { title: "Read the issues", text: "The points that matter most to your client come first." },
      { title: "Send your response", text: "Edit the suggested changes and return the draft in Word." },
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
    h1: "Find the contracts that need consent before closing",
    lede: "Whitlock reads the contracts in the data room and sorts them by consent, with the clause behind each answer.",
    doesTitle: "Know who has to say yes",
    does: [
      { clip: "consent", title: "One list, with the clause attached", text: "Open any contract at the words that decide it. The unclear ones are marked too, so a lawyer reads those first." },
      { clip: "consent-track", title: "Follow each consent until it arrives", text: "Put the consents on the closing checklist and mark each one as requested or received. The whole deal team sees the same list." },
      { clip: "consent-verify", title: "Divide the reading", text: "Assign contracts to colleagues and mark each one as verified or flagged. You can see at once what nobody has checked." },
    ],
    steps: "From data room to consent list in three steps",
    how: [
      { title: "Add the contracts", text: "Upload the folder, with any amendments." },
      { title: "See the list", text: "Each contract is marked as consent needed, not needed or unclear." },
      { title: "Request the consents", text: "Start with the contracts that matter most to the deal." },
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
    h1: "Turn a data room into an issues list, ranked by risk",
    lede: "Whitlock reads every file, puts the serious problems first and lists what appears to be missing.",
    doesTitle: "Know where to look first",
    does: [
      { clip: "risk", title: "The deal problems at the top", text: "Each issue is rated high, medium or low and comes with a suggested next step. Open it to read the clause that caused it." },
      { clip: "consent", title: "The contracts that need consent", text: "Whitlock checks the whole data room for change-of-control and assignment terms. You get the list before it becomes a closing problem." },
      { clip: "wall-deal", title: "Only the deal team gets in", text: "Choose who can open the data room. Anyone with a conflict is blocked, even if that person is an administrator." },
    ],
    steps: "From data room to issues list in three steps",
    how: [
      { title: "Add the data room", text: "Upload the folder or one zip file." },
      { title: "Say what matters", text: "Tell Whitlock what the client cares about most in this deal." },
      { title: "Work down the list", text: "Start with the high-risk issues and open the document behind each one." },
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
    h1: "Summarize a deposition with the page and line for each admission",
    lede: "Whitlock reads the transcript, sorts the testimony by topic and pulls out the admissions that matter.",
    doesTitle: "The testimony, ready to use",
    does: [
      { clip: "depo", title: "Admissions in the witness’s own words", text: "Each one shows the page and line, and opens the transcript right there. You can quote it without searching for it again." },
      { clip: "conflict", title: "Catch the story that changed", text: "Compare the testimony with the emails, logs and reports in the case. Whitlock shows you where the accounts disagree." },
      { clip: "draft", title: "Go from transcript to motion", text: "Turn the testimony into a first draft with the source beside each fact. Then format it for court and finish it in Word." },
    ],
    steps: "From transcript to summary in three steps",
    how: [
      { title: "Add the transcript", text: "Upload the version with page and line numbers." },
      { title: "Read the summary", text: "See the testimony by topic, then the key admissions." },
      { title: "Plan the next step", text: "Use the suggested follow-up questions for the next witness." },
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
    h1: "Build a case chronology from every document in the file",
    lede: "Whitlock pulls the events out of emails, reports and testimony, puts them in order and links each one to its source.",
    doesTitle: "What happened, in order",
    does: [
      { clip: "timeline", title: "Every event opens its document", text: "One timeline covers the whole file, with the quote and page behind each entry. Add your own events, and they stay when new files come in." },
      { clip: "conflict", title: "See where two documents disagree", text: "The log says January 8 and the witness says January 10. Whitlock puts them side by side, and you decide which one to use." },
      { clip: "wall-case", title: "Keep your case theory in the team", text: "Choose who can open the chronology and the files behind it. Everyone else in the firm is blocked." },
    ],
    steps: "From case file to timeline in three steps",
    how: [
      { title: "Add the case file", text: "Upload the emails, reports, records and transcripts." },
      { title: "Read the timeline", text: "Filter it by person or by issue, and open the source behind any event." },
      { title: "Settle the conflicts", text: "Decide which date is right, then download the chronology for Word." },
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
    h1: "Draft discovery responses and objections from the case file",
    lede: "Whitlock answers each request, suggests objections and marks what the client must confirm. You decide what to serve.",
    doesTitle: "Start from a full draft",
    does: [
      { clip: "objection", title: "A draft answer to every request", text: "Each response comes with the objections that may apply and the reason for each. Where the file does not say, Whitlock leaves a note to confirm." },
      { clip: "court-response", title: "Court format, already done", text: "Get a Word file with the caption, numbered lines and signature block. The date and signature stay blank for you." },
      { clip: "wall-privilege", title: "Privileged files stay closed", text: "Choose who can open the client’s interviews and notes. Whitlock keeps them out of everyone else’s searches too." },
    ],
    steps: "From requests to draft responses in three steps",
    how: [
      { title: "Add the requests", text: "Upload them with a short summary of your client’s position." },
      { title: "Edit the draft", text: "Keep the objections that apply and remove the rest." },
      { title: "Ask the client once", text: "Send one list of everything that still needs an answer." },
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
    h1: "Abstract a commercial lease with the clause behind every term",
    lede: "Whitlock puts rent, dates, options and repairs on one page. Select a term to read the clause it came from.",
    doesTitle: "The lease on one page",
    does: [
      { clip: "abstract", title: "Every term opens its clause", text: "Rent, options, repairs and unusual clauses are all on one page. If the lease says nothing about parking, the abstract says that too." },
      { clip: "reminder", title: "A reminder before each notice date", text: "Whitlock takes the renewal and notice dates from the lease. Your team is reminded 90, 30 and 7 days before each one." },
      { clip: "table", title: "A whole portfolio in one table", text: "Ask which leases can end early, or who pays for the roof. You get the answer for every property, with the quote beside it." },
    ],
    steps: "From lease to abstract in three steps",
    how: [
      { title: "Add the lease", text: "Upload it with its amendments, so the latest terms are there." },
      { title: "Check the abstract", text: "Open the clause behind the rent, the dates and the options." },
      { title: "Share it", text: "Download it for Word, or save the format for the next lease." },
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
    h1: "Review an employment agreement for the state it applies to",
    lede: "Tell Whitlock where the employee works. It marks the terms that may not hold up and suggests better wording.",
    doesTitle: "See the weak terms first",
    does: [
      { clip: "flags", title: "The terms that may not hold up", text: "A two-year non-compete with no area defined is the kind of term Whitlock marks. Each one opens the clause and says what to confirm." },
      { clip: "redline-employment", title: "Better wording, ready in Word", text: "Whitlock writes a replacement for each term of concern. Accept the ones you want as tracked changes." },
      { clip: "wall-pay", title: "Keep salaries out of sight", text: "Choose who can open the agreement and the pay schedule. Everyone else in the firm is blocked." },
    ],
    steps: "From agreement to suggested changes in three steps",
    how: [
      { title: "Add the agreement", text: "Upload it with any side letters." },
      { title: "Name the state", text: "Tell Whitlock the state or country where the employee works." },
      { title: "Check each marked term", text: "Confirm it against current law, then keep or change the wording." },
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
    h1: "Review a severance offer and draft the reply",
    lede: "Whitlock finds what is missing or one-sided for the employee and writes the email that asks for more.",
    doesTitle: "From their offer to your reply",
    does: [
      { clip: "reply", title: "The email that asks for more", text: "Whitlock drafts a short reply with the changes worth asking for. Each request opens the clause it answers." },
      { clip: "severance-steps", title: "Represent the employer instead", text: "Change the steps to look for risks on the other side, then save that version. Your firm can use both." },
      { clip: "wall-severance", title: "A private matter stays private", text: "Choose who can open the file. Everyone else in the firm is blocked, including administrators." },
    ],
    steps: "From offer to reply in three steps",
    how: [
      { title: "Add the offer", text: "Upload the agreement from the employer." },
      { title: "Read the concerns", text: "See the payment, the release and the deadlines, with the problems first." },
      { title: "Send the reply", text: "Edit the draft and send it from your own email." },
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
  h1: "Pick a task and see the finished work",
  lede: "Choose the document on your desk. See what Whitlock prepares from it, and what your lawyers check.",
  steps: "From documents to finished work in three steps",
  how: [
    { title: "Pick a task", text: "NDA reviews, deposition summaries, lease abstracts and more are ready to run." },
    { title: "Add the file", text: "Upload one document or the whole folder." },
    { title: "Check and send", text: "Open the source behind each finding, edit the result and download it." },
  ],
  faq: [
    { q: "What if our task is not listed?", a: "Describe the task in plain English, and Whitlock suggests the steps for you to review and save." },
    { q: "Do workflows cost extra?", a: "No. They are included in every plan." },
    { q: "Can we send results straight to a client?", a: "No. Each result is a first draft that a lawyer should check first." },
  ],
};
