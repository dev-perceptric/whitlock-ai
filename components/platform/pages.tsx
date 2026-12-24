import type { StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { AskDemo } from "@/components/home/demos/AskDemo";
import { CheckDemo } from "@/components/home/demos/CheckDemo";
import { DraftDemo } from "@/components/home/demos/DraftDemo";
import type { Move } from "@/components/home/demos/Guide";
import { HandOverDemo } from "@/components/home/demos/HandOverDemo";
import { InjuryDemo } from "@/components/home/demos/InjuryDemo";
import { OutlookDemo } from "@/components/home/demos/OutlookDemo";
import { WordDemo } from "@/components/home/demos/WordDemo";
import { WorkflowDemo } from "@/components/home/demos/WorkflowDemo";
import { Jobs } from "@/components/home/Jobs";
import administrator from "@/components/home/photos/administrator.webp";
import answering from "@/components/home/photos/answering.webp";
import associate from "@/components/home/photos/associate.webp";
import citing from "@/components/home/photos/citing.webp";
import client from "@/components/home/photos/client.webp";
import drafting from "@/components/home/photos/drafting.webp";
import meeting from "@/components/home/photos/meeting.webp";
import office from "@/components/home/photos/office.webp";
import paralegal from "@/components/home/photos/paralegal.webp";
import type { PlatformSlug } from "@/lib/platform";
import { TEMPLATES } from "@/lib/templates";
import { DemandDemo } from "./demos/DemandDemo";
import { MatrixDemo } from "./demos/MatrixDemo";
import { SpecialsDemo } from "./demos/SpecialsDemo";
import type { ClipName } from "./scenes";

type Item = { title: string; text: string };
/** A point with a `clip` plays as a short scene. The rest are text. */
type Point = Item & { clip?: ClipName };
type Demo = { demo: ReactNode; moves: Move[] };

export type PlatformContent = Demo & {
  /** The page's name in search results and browser tabs. */
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** Something people need to know before they rely on this. */
  care?: string;
  pointsTitle: string;
  points: Point[];
  /** A second thing to try. `demo` plays by itself, and `more` is any other part. */
  second?: { title: string; text: string } & (Demo | { more: ReactNode });
  stepsTitle: string;
  steps: Item[];
  photo: { src: StaticImageData; alt: string };
  faq: { q: string; a: string }[];
  related: PlatformSlug[];
};

export const NO_REAL_RECORDS = "Please use made-up records for now. We’re still putting the medical privacy agreements in place.";
export const REAL_RECORDS = {
  q: "Can I use it with real medical records?",
  a: "Please hold off for now. We’re still putting the medical privacy agreements in place. Until they’re ready, it’s best to try Whitlock with made-up records, or with ones that have the patient’s details taken out.",
};
export const SCANS = {
  q: "Can it read scanned pages?",
  a: "Scanned pages need to have text on them, so run those through text recognition (often called OCR) first. That way, nothing in the file gets missed.",
};

export const OVERVIEW: PlatformContent = {
  title: "The Whitlock platform: AI for law firms, from case file to first draft",
  description: "See how Whitlock reads a matter’s files, compares them, drafts from them and works inside Word and Outlook, with links back to the page.",
  h1: "The Whitlock platform, from case file to first draft",
  lede: "Bring a matter’s files together, ask what’s in them, and get a first draft you can check. Your files stay with the matter, so you don’t have to add them again for each job.",
  demo: <HandOverDemo />,
  moves: [
    { say: "Attach the contract", click: ".r-attach", hold: 1500 },
    { say: "Say what you need", click: ".r-up", hold: 2600 },
    { say: "Pick the fixes", click: ".r-rule:nth-of-type(2) button[aria-pressed='false']", after: ".r-reply", hold: 1700 },
    { say: "Download the redline", click: ".r-go", hold: 3600 },
  ],
  pointsTitle: "Made so you can check its work",
  points: [
    { clip: "ask", title: "Sources you can open", text: "Answers link to the page they came from, because a claim you can’t trace isn’t much use in a legal file." },
      { clip: "duplicate", title: "Doubts out in the open", text: "When a bill looks like a repeat or a fact doesn’t match its page, Whitlock points it out and leaves the call to you." },
    { clip: "wall", title: "Walls around each matter", text: "An ethical wall keeps people with a conflict away from a case. Yours can block anyone, admins included." },
  ],
  stepsTitle: "How a matter moves through Whitlock",
  steps: [
    { title: "Bring the files together", text: "Make a Vault, which is a private folder for the matter. PDF, Word, Excel, PowerPoint and email files all work." },
    { title: "Find out what they say", text: "Ask a question in plain English, or put the same question to every file in a table." },
    { title: "Turn it into a draft", text: "Start from an answer or run a workflow, then edit the draft on the page." },
    { title: "Finish where you already work", text: "Take it into Word with tracked changes. A lawyer reads it before it goes out." },
  ],
  photo: { src: office, alt: "Four colleagues talking around a low table in a bright office" },
  faq: [
    { q: "Do I need to buy each part on its own?", a: "No. Threads, Vaults, review tables, workflows and the Word add-in come with every plan. Plans differ in how much AI and storage you get, and in sign-in options for larger firms." },
    { q: "Does my work train the AI?", a: "No. Whitlock uses Anthropic’s AI, and your content isn’t used to train their models. Your firm can bring its own Anthropic key too." },
    { q: "Does Whitlock give legal advice?", a: "No. Whitlock is software, and it helps you prepare your work. The judgment stays with you." },
  ],
  related: [],
};

export const CONTENT: Record<PlatformSlug, PlatformContent> = {
  "matter-intelligence": {
    title: "Matter Intelligence: ask your legal files a question · Whitlock",
    description: "Ask a case file or a stack of contracts a question in plain English. Whitlock answers with links to the file and page, so you can check it.",
    h1: "Ask your case file a question, and see the page behind the answer",
    lede: "Put a matter’s files in one place and ask the way you’d ask a colleague. Answers come with pin cites, which are links to the exact page, so checking one takes a click.",
    demo: <AskDemo />,
    moves: [
      { say: "Ask a question", click: ".a-next button:nth-of-type(1)", hold: 3400 },
      { say: "Open a source", click: ".a-answer li:nth-child(2) button", hold: 2800 },
      { say: "Ask another", click: ".a-next button:nth-of-type(2)", hold: 4000 },
    ],
    pointsTitle: "Answers you can stand behind",
    points: [
      { clip: "ask", title: "Open the exact words", text: "Pick a source number and the file opens at its page with the words marked, so you don’t have to hunt for them." },
      { title: "See which quotes need a look", text: "If Whitlock quotes something it can’t find in the file, it flags the quote. You’ll know before you rely on it." },
      { clip: "table", title: "Ask every file at once", text: "Put one question to the whole Vault, and see each file’s answer side by side in the chat." },
      { title: "Look beyond the file", text: "Threads can also search the web, SEC filings, EU law, and the US Code and federal regulations. Whitlock is told to keep client names and private facts out of those searches, and an admin can turn any of them off." },
      { clip: "timeline", title: "Find out who knew what, and when", text: "Whitlock can pull people, dates and events into a facts table. Then you can ask who knew something, and it points to the earliest file that shows it." },
      { title: "Keep a thread to yourself", text: "Your threads are private until you share them. A colleague can read a shared one only if they’re allowed to see the files behind it." },
    ],
    stepsTitle: "From a folder of files to an answer",
    steps: [
      { title: "Make a Vault", text: "It’s a private folder for your matter, and you choose who can open it." },
      { title: "Add the files", text: "Drop in PDFs, Word files, spreadsheets, slides or saved emails. A whole folder works too." },
      { title: "Ask in plain English", text: "Try “When did she first report back pain?” A specific question usually gets a more useful answer." },
      { title: "Check, then use it", text: "Open the sources, then copy the answer with them or take it into Word." },
    ],
    photo: { src: associate, alt: "A woman in a teal blazer smiling at someone off camera" },
    faq: [
      { q: "How much can I add?", a: "A single file can be up to 200 MB, and a zip can be up to 5 GB. You can add up to 5,000 files at a time, as long as they fit in your plan’s storage." },
      { q: "What if an answer is wrong?", a: "It can happen, so we built Whitlock to be checked. Answers link to the page they came from, and a quote that isn’t in the file gets flagged. Please have a lawyer read anything before it goes out." },
      SCANS,
    ],
    related: ["document-review-matrix", "work-product-drafting", "practice-workflows"],
  },

  "document-review-matrix": {
    title: "Document Review Matrix: compare contracts in one table · Whitlock",
    description: "Ask the same question of every contract or lease and get one table back. Each cell shows the answer, the exact quote and the page. Export to Excel.",
    h1: "Ask every document the same question, and get one table back",
    lede: "Reading 40 leases for one clause takes days. Add your question as a column, and Whitlock reads each file and fills in the table, with the quote and page behind each answer.",
    demo: <MatrixDemo />,
    moves: [
      { say: "Open an answer", click: ".x-demo tbody tr:nth-child(1) td:nth-of-type(2) button" },
      { say: "Verify the row", click: ".x-ok", hold: 1700 },
      { say: "Spot the odd one", click: ".x-demo tbody tr:nth-child(3) td:nth-of-type(2) button", hold: 2600 },
      { say: "Flag it", click: ".x-flag", hold: 2600 },
    ],
    pointsTitle: "Built for a team that has to check it",
    points: [
      { clip: "abstract", title: "Ask up to 20 questions", text: "Each one becomes a column. If you’re not sure how to word it, Whitlock can write the question for you." },
      { title: "Choose the kind of answer", text: "Ask for a date, an amount, a yes or no, the exact words, or a pick from your own list. That keeps a column easy to sort through." },
      { clip: "verify", title: "Share out the reading", text: "Assign files to colleagues, leave comments, and mark each file verified or flagged, so everyone can see what’s left." },
      { title: "Correct it by hand", text: "Change an answer yourself and your version is kept, even if the table runs again." },
      { clip: "table", title: "Ask the table a question", text: "Once it’s filled in, you can ask about the whole table, such as which contracts have no cap." },
      { title: "Take it into Excel", text: "The Excel file has a sheet of answers and a sheet of sources, so the quotes and pages travel with it. CSV works too." },
    ],
    stepsTitle: "Set up a review in a few minutes",
    steps: [
      { title: "Pick the files", text: "Choose the Vault that holds your contracts, leases or records." },
      { title: "Add your questions", text: "Start with one or two, and check the first answers before you add more. It’s the easiest way to get the wording right." },
      { title: "Let it read", text: "Whitlock works through the files and fills in each cell. When it can’t find an answer in a file, the cell says so." },
      { title: "Verify and export", text: "Open the quotes that matter most, mark the files you’ve checked, and download the table." },
    ],
    photo: { src: meeting, alt: "Two colleagues going over papers at a meeting table" },
    faq: [
      { q: "What is a review matrix used for?", a: "It’s a good fit when many files need the same reading, such as due diligence, a lease portfolio or a set of vendor contracts. Each file is a row, each question is a column, and gaps are easy to spot." },
      { q: "Can I run one answer again?", a: "Yes. You can run a single cell again or change a column’s question, and the rest of the table stays as it was." },
      { q: "Will it catch everything?", a: "We can’t promise that. Each answer shows its quote and page so your team can check, and it’s wise to read the high-risk clauses yourself." },
    ],
    related: ["matter-intelligence", "practice-workflows", "redlining-and-matter-email"],
  },

  "work-product-drafting": {
    title: "Work Product Drafting: AI legal drafting from your files · Whitlock",
    description: "Turn an answer into a draft, edit it on the page, check the cases it cites and lay it out on standard or California court paper as a Word file.",
    h1: "Legal drafting that starts from your own files",
    lede: "A blank page is the slowest part. Open any answer as a document, fix the wording yourself, and lay it out for court when it’s ready.",
    care: "Local rules vary, so please check them before you file.",
    demo: <DraftDemo />,
    moves: [
      { say: "Fix the wording", click: ".q-fix[aria-pressed='false']", hold: 2600 },
      { say: "Add a caption", click: ".q-bar div button:nth-of-type(2)", hold: 2600 },
      { say: "Try California", click: ".q-bar div button:nth-of-type(3)", hold: 3000 },
      { say: "Take it into Word", click: ".q-go" },
    ],
    pointsTitle: "From first draft to something you’d sign",
    points: [
      { title: "Type right on the draft", text: "Your changes save on their own. The original answer stays in the thread, so you can always go back to it." },
      { clip: "draft", title: "Lay it out for court", text: "Choose standard court paper or California’s 28 numbered lines. Whitlock leaves the date and signature blank for you." },
      { title: "Reuse your best clauses", text: "Save a clause from any file to your firm’s library, with notes on when to use it. In Word, Whitlock fits the party names to the document you have open." },
      { clip: "redline", title: "Get suggested edits", text: "Ask for changes to a contract and download them as tracked changes. You decide on each one." },
      { title: "Draft a set of deal papers", text: "From a term sheet, Whitlock drafts a purchase agreement, disclosure schedules, an officer’s certificate and a board consent. It then lists any draft where the names or defined terms don’t match." },
      { clip: "closing", title: "Track what closing needs", text: "A closing checklist lists what a purchase agreement asks for, who’s responsible and which section says so." },
    ],
    second: {
      title: "Check the cases you cite",
      text: "Whitlock looks up each case in your brief and warns you when the name is wrong or no case matches. The cases below are made up.",
      demo: <CheckDemo />,
      moves: [
        { say: "A good citation", click: ".c-demo li:nth-child(1) button" },
        { say: "A wrong name", click: ".c-demo li:nth-child(2) button", hold: 2600 },
        { say: "A missing case", click: ".c-demo li:nth-child(3) button", hold: 2600 },
      ],
    },
    stepsTitle: "How a draft comes together",
    steps: [
      { title: "Ask for what you need", text: "Say what the document is for and who will read it. Those two details usually improve a first draft the most." },
      { title: "Open it as a document", text: "Edit it on the page. Follow-up questions use your version, so you don’t have to explain your changes." },
      { title: "Check the support", text: "Open the sources and run the citation check, because a clean draft can still rest on a weak point." },
      { title: "Finish in Word", text: "Download the Word file, and have a lawyer read it before it’s filed or sent." },
    ],
    photo: { src: citing, alt: "A smiling lawyer in a navy suit outside an office building" },
    faq: [
      { q: "What does “work product” mean here?", a: "We mean the documents a legal team prepares, such as motions, memos and letters. The name doesn’t say anything about privilege, which depends on your matter and the rules that apply." },
      { q: "What doesn’t the court layout cover yet?", a: "It doesn’t cover federal courts in California, tables of contents or authorities, certificates of service, or word limits. You’ll need to add those yourself for now." },
      { q: "Can I use our own standard forms?", a: "Yes. Your firm can mark a standard form for purchase agreements in the Library, and a new document set follows it." },
    ],
    related: ["redlining-and-matter-email", "matter-intelligence", "practice-workflows"],
  },

  "practice-workflows": {
    title: `Practice Workflows: ${TEMPLATES.length} legal workflows ready to run · Whitlock`,
    description: `Run ${TEMPLATES.length} ready-made legal workflows on your files, from NDA review to deposition summaries, or build your own by describing the job.`,
    h1: "Legal workflows for the jobs you do again and again",
    lede: `Some work follows the same steps each time. A workflow saves those steps, so you can run them on the next file. There are ${TEMPLATES.length} ready to use, and you can change any of them.`,
    demo: <WorkflowDemo />,
    moves: [
      { say: "Run it on a file", click: ".f-run", hold: 900 },
      { say: "See admissions", click: ".f-tabs button:nth-of-type(1)", after: ".f-out[data-on]", hold: 2800 },
      { say: "Plan next steps", click: ".f-tabs button:nth-of-type(2)", hold: 2800 },
    ],
    pointsTitle: "Your firm’s way of working, saved",
    points: [
      { clip: "depo", title: "See every step", text: "Each step is written in plain English, so you can read exactly what Whitlock is asked to do and change it." },
      { clip: "build", title: "Describe one, and get a start", text: "Tell Whitlock about the job, and it sets up the steps for you to look over. Save it when you’re happy, and the whole firm can use it." },
      { clip: "consent", title: "Read a whole Vault", text: "Some workflows go through every file in a matter. The change of control check does, then puts what it finds in one table." },
    ],
    second: {
      title: `Pick your practice area to see all ${TEMPLATES.length}`,
      text: "Use one as it is, or make it your own. Each one gives you a first draft to check.",
      more: <Jobs />,
    },
    stepsTitle: "Run your first one",
    steps: [
      { title: "Choose a workflow", text: "The NDA review is a friendly place to start, because it’s short and easy to check." },
      { title: "Give it what it needs", text: "Pick a file from a Vault or paste in text. Some workflows take a whole Vault or a short note from you." },
      { title: "Read the result", text: "You’ll see what came out of each step, so it’s clear how Whitlock got to the end." },
      { title: "Make it yours", text: "Change a step to match how your firm does it, then use that version next time." },
    ],
    photo: { src: administrator, alt: "A smiling woman in a navy sweater leaning on a brick wall" },
    faq: [
      { q: "Do I need to know how to code?", a: "No. Steps are written the way you’d brief a colleague, and you can try a workflow out while you’re building it." },
      { q: "Can I move a workflow to another firm?", a: "Yes. You can save one as a file and import it somewhere else. The file holds the steps only, and nothing about your firm or its matters." },
      { q: "Is the result ready to send?", a: "Please treat it as a first draft. A workflow saves you the setup, and a lawyer still needs to read what comes back." },
    ],
    related: ["work-product-drafting", "document-review-matrix", "medical-chronologies"],
  },

  "redlining-and-matter-email": {
    title: "Redlining in Word and matter email in Outlook · Whitlock",
    description: "Review contracts in Word with tracked changes and reasons, then save email to the right matter, ask about it and draft a reply from Outlook.",
    h1: "Redline contracts in Word, and file email to the right matter",
    lede: "You already live in Word and Outlook, so Whitlock opens beside your work there. It suggests the wording, and you choose what goes in.",
    demo: <WordDemo />,
    moves: [
      { say: "Apply a fix", click: ".d-issue:nth-child(2) .d-yes", hold: 2800 },
      { say: "Skip one", click: ".d-issue:nth-child(4) .d-do button:nth-of-type(2)", hold: 1700 },
      { say: "Apply the last", click: ".d-issue:nth-child(3) .d-yes", hold: 2800 },
    ],
    pointsTitle: "A first pass, right in the document",
    points: [
      { clip: "redline", title: "Real tracked changes", text: "Each edit goes in as a tracked change with its reason in a comment, so the other side sees the redline they’re used to." },
      { title: "Three checks in one review", text: "Whitlock compares the contract with your playbook, looks for risky terms and proofreads it. You get one list, with the most important points first." },
      { title: "Your playbook, applied", text: "A playbook is your firm’s list of terms you accept. Import the guide you already have, and a rule Whitlock couldn’t check is marked as not checked." },
      { clip: "email", title: "Email saved with the matter", text: "Save a message from Outlook to its matter, and each attachment becomes its own file next to it." },
      { title: "Answers beside the page", text: "Ask about the words you’ve selected or the whole document, and search a Vault at the same time." },
      { clip: "wall", title: "The same matter walls", text: "Files behind an ethical wall stay hidden in Word and Outlook too." },
    ],
    second: {
      title: "File and answer email in Outlook",
      text: "Save the message, ask about the thread, or start from a drafted reply. Whitlock reads the email you have open, and you press send.",
      demo: <OutlookDemo />,
      moves: [
        { say: "Save it", click: ".o-go" },
        { say: "Ask about it", click: ".o-tabs button:nth-of-type(2)", hold: 2600 },
        { say: "Draft a reply", click: ".o-tabs button:nth-of-type(3)", hold: 2800 },
      ],
    },
    stepsTitle: "A contract review, start to finish",
    steps: [
      { title: "Open the contract", text: "Start Whitlock from the ribbon, and it opens in a panel beside your document." },
      { title: "Run the review", text: "You’ll get a list of issues with suggested wording. The high-risk ones are a good place to begin." },
      { title: "Decide on each point", text: "Apply the fixes you agree with and skip the rest. They go in as tracked changes, so you can still reject one later in Word." },
      { title: "Send it yourself", text: "In Outlook, open the drafted reply in Outlook’s own window, read it over and press send when you’re happy." },
    ],
    photo: { src: drafting, alt: "A lawyer in a striped blazer working on a laptop" },
    faq: [
      { q: "Which versions does it work with?", a: "In Word, you’ll need Word 2021 or later, Microsoft 365, or Word for the web. In Outlook, it works on the web, in new and classic Outlook for Windows, and on Mac." },
      { q: "Can Whitlock send email for me?", a: "No. The Outlook add-in can read the email you have open, and it can’t change or send mail. You press send." },
      { q: "How do we set it up for everyone?", a: "Your Microsoft 365 admin can add it for the whole firm from the admin center. An admin in Whitlock can also turn the add-ins off." },
    ],
    related: ["work-product-drafting", "document-review-matrix", "matter-intelligence"],
  },

  "medical-chronologies": {
    title: "Medical Chronologies for personal injury cases · Whitlock",
    description: "Turn medical records into a dated chronology with the provider, quote and page for each visit. See gaps in care and records that never arrived.",
    h1: "Medical chronologies for injury cases, with the page behind each visit",
    lede: "Whitlock reads the records and puts visits, injuries and bills in date order. Each one has its provider, quote and page, so you can trace any line back to the chart.",
    care: NO_REAL_RECORDS,
    demo: <InjuryDemo />,
    moves: [
      { say: "Open a visit", click: ".i-rows button:nth-of-type(2)", hold: 2800 },
      { say: "Read the MRI", click: ".i-rows button:nth-of-type(3)", hold: 2800 },
      { say: "Find missing records", click: ".i-tabs button:nth-of-type(2)", hold: 2600 },
      { say: "See what gave it away", click: ".i-miss button:nth-of-type(2)", hold: 2800 },
    ],
    pointsTitle: "More than a list of dates",
    points: [
      { clip: "gap", title: "Gaps in care", text: "Whitlock lists breaks of more than 30 days between visits after the injury. It’s better to hear about those early, before an adjuster asks." },
      { clip: "missing", title: "Records that never arrived", text: "It looks for clues, such as a referral nobody followed up, a scan with no result, or page numbers that skip." },
      { title: "Letters asking for them", text: "Whitlock writes one request per provider and keeps track of what’s late. You read each letter and send it yourself." },
      { clip: "check", title: "Doubtful facts, marked", text: "When a quote, date or amount doesn’t match the page, the fact is marked “Check this” until someone looks at it." },
      { title: "Your corrections, kept", text: "Facts you add or change stay put when a file is read again." },
      { title: "Limitations dates in view", text: "Enter the date yourself, since the rules differ by state and claim. Whitlock reminds the matter’s team 180, 90, 30 and 7 days before." },
    ],
    stepsTitle: "From a stack of records to a chronology",
    steps: [
      { title: "Start an injury case", text: "Add what happened, the date of loss and the insurer. The date helps Whitlock leave out care from before the injury when it looks for missing records." },
      { title: "Add the records", text: "Put records and bills in the case’s Vault, then ask Whitlock to read the new files." },
      { title: "Clear the marks", text: "Look at the facts marked “Check this” first, because those are the ones most likely to be off." },
      { title: "Ask for what’s missing", text: "Go through the list, and still ask your client who they saw. The list can only point to care that the file mentions." },
    ],
    photo: { src: paralegal, alt: "A woman with glasses and a cream jacket in front of a whiteboard" },
    faq: [
      REAL_RECORDS,
      { q: "If nothing is listed as missing, is the file complete?", a: "Not always. It only means nothing in the file points to something else, so it’s still worth asking your client who they saw." },
      SCANS,
    ],
    related: ["medical-specials", "settlement-demands", "matter-intelligence"],
  },

  "medical-specials": {
    title: "Medical Specials: medical billing summaries for injury cases · Whitlock",
    description: "Add up medical bills by provider for a personal injury claim. Whitlock marks possible duplicates and links each amount to the bill it came from.",
    h1: "Medical billing summaries for injury cases, added up by provider",
    lede: "“Specials” are the medical bills that go into a claim. Whitlock pulls each charge from the bills, adds them up by provider and links each amount to the bill behind it.",
    care: NO_REAL_RECORDS,
    demo: <SpecialsDemo />,
    moves: [
      { say: "Open a bill", click: ".i-rows li:nth-child(2) > button", hold: 2400 },
      { say: "Look at the repeat", click: ".i-rows li:nth-child(3) > button", hold: 2600 },
      { say: "Leave it out", click: ".y-out", hold: 3200 },
    ],
    pointsTitle: "A total you can explain",
    points: [
      { clip: "duplicate", title: "Possible duplicates, marked", text: "Bills with the same provider, date and amount get a mark. They keep counting until you decide, so nothing drops out without you knowing." },
      { title: "Totals that hide among charges", text: "If a bill equals the charges next to it, it may be their total. Whitlock marks it “Check this” so it isn’t counted twice by accident." },
      { title: "Bills with no visit", text: "Whitlock also lists a visit with no bill, or a bill with no record of the visit. Either one could mean a record is missing." },
      { clip: "demand", title: "The same number in the letter", text: "The table of bills in the demand letter is worked out from these figures. If a bill changes later, redraft that section to bring it up to date." },
      { clip: "check", title: "Amounts you can trace", text: "Open any charge to see the bill it came from, with the words marked on the page." },
      { title: "Paid and balance, if you need them", text: "The Medical bills summary workflow makes a table with billed, paid and balance columns from the bills you give it." },
    ],
    stepsTitle: "Get to a total you trust",
    steps: [
      { title: "Add the bills", text: "Put them in the case’s Vault with the records, so Whitlock can match each bill to a visit." },
      { title: "Read the new files", text: "Whitlock pulls out the date, provider and amount for each charge." },
      { title: "Settle the marks", text: "Choose “Leave out” or “Keep both” for each possible duplicate. Your choice changes the total straight away." },
      { title: "Use it in the demand", text: "The specials section of the letter starts from the same bills." },
    ],
    photo: { src: answering, alt: "A woman in a red top reading email on her laptop" },
    faq: [
      REAL_RECORDS,
      { q: "Does the total show what was paid?", a: "No. The Specials total adds up the amounts billed, and it doesn’t know what was paid or written off. Rules on which figure you can claim differ by state, so please check yours." },
      { q: "Does an insurer’s list of claims count as a bill?", a: "No. A health plan’s list doesn’t count as the provider’s own bill, so you’ll still see that bill listed as missing." },
    ],
    related: ["medical-chronologies", "settlement-demands", "document-review-matrix"],
  },

  "settlement-demands": {
    title: "Settlement Demands: demand letters drafted from the records · Whitlock",
    description: "Draft a personal injury demand letter from the case facts, one section at a time. Open the record behind a line, fill in the blanks and approve it.",
    h1: "Demand letters drafted from the records, with sources you can check",
    lede: "Whitlock drafts the letter one section at a time from your case details and the facts in the file. You check it, change it and approve it before anything goes out.",
    care: NO_REAL_RECORDS,
    demo: <DemandDemo />,
    moves: [
      { say: "Check a source", click: ".z-letter .i-cite:nth-of-type(2)", hold: 2800 },
      { say: "Fill in the blank", click: ".z-fill[aria-pressed='false']", hold: 2400 },
      { say: "Approve the section", click: ".x-ok", hold: 2800 },
    ],
    pointsTitle: "A draft that shows its work",
    points: [
      { title: "Five sections to work through", text: "The letter covers liability, treatment, medical specials, pain and suffering, and the demand. Taking one at a time makes a long letter easier to check." },
      { clip: "demand", title: "Sources beside the text", text: "Pick a citation to see the quote on its page. If the file has changed since, you’ll still see the words as they were cited." },
      { clip: "confirm", title: "Blanks you can’t miss", text: "When the file doesn’t say something, the draft leaves a note such as [CONFIRM: wage loss] for you to fill in." },
      { title: "Your tone", text: "Ask for a more persuasive or a shorter version, or describe the change in your own words. Undo brings the last one back." },
      { clip: "check", title: "A check before it goes", text: "“Check before sending” lists what still needs a look, so a loose end is easier to catch." },
      { title: "Two ways to download", text: "Take the letter with citations and a list of sources for your file, or as a plain copy to send." },
    ],
    stepsTitle: "From the file to a finished letter",
    steps: [
      { title: "Get the facts in order", text: "Clear the marks in the chronology and the bills first, because the letter is built from them." },
      { title: "Draft each section", text: "Start with liability. Once that reads well, the rest of the letter has something to stand on." },
      { title: "Fill in and approve", text: "Answer the notes Whitlock left, edit the wording, and approve a section when you’re happy with it." },
      { title: "Read it once more, then send", text: "Download the Word file and have a lawyer read the whole letter. Whitlock never sends it for you." },
    ],
    photo: { src: client, alt: "A lawyer smiling across the table at two clients" },
    faq: [
      REAL_RECORDS,
      { q: "Does Whitlock decide how much to demand?", a: "The amount is your call. Whitlock can add up the bills and draft the wording, and a lawyer decides what the case is worth." },
      { q: "Can two people work on the same letter?", a: "Yes. If you both change a section at once, the second person is told, and their text stays on the screen so it isn’t lost." },
    ],
    related: ["medical-chronologies", "medical-specials", "work-product-drafting"],
  },
};
