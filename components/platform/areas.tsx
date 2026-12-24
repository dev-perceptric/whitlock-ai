import type { Move } from "@/components/home/demos/Guide";
import { InjuryDemo } from "@/components/home/demos/InjuryDemo";
import { TableDemo } from "@/components/home/demos/TableDemo";
import { WordDemo } from "@/components/home/demos/WordDemo";
import { WorkflowDemo, type Job } from "@/components/home/demos/WorkflowDemo";
import associate from "@/components/home/photos/associate.webp";
import citing from "@/components/home/photos/citing.webp";
import drafting from "@/components/home/photos/drafting.webp";
import meeting from "@/components/home/photos/meeting.webp";
import office from "@/components/home/photos/office.webp";
import type { AreaSlug } from "@/lib/practice-areas";
import { AreaDemo } from "./demos/AreaDemo";
import { NO_REAL_RECORDS, REAL_RECORDS, SCANS, type PlatformContent } from "./pages";

const ACCIDENT: Job = {
  file: "Crash report: Reyes",
  steps: ["Report summary", "Liability facts"],
  result: [
    { name: "Helps the claim", rows: [["The other driver was cited for running a red light", "p. 2"], ["A witness saw the light change first", "p. 3"]] },
    { name: "Hurts the claim", rows: [["The road was wet and it was getting dark", "p. 1"], ["Our client said she “felt fine” at the scene", "p. 4"]] },
    { name: "Follow-ups", rows: [["Call the witness at the bus stop", "p. 3"], ["Ask the city for the traffic camera video", "p. 2"]] },
  ],
};

export const CHRONOLOGY: Job = {
  file: "Marsh case files",
  steps: ["Events by document", "Chronology"],
  result: [
    { name: "Chronology", rows: [["Jan 8: the driver reports soft brakes", "Repair log, p. 2"], ["Jan 9: the manager puts off the repair", "Email, p. 1"], ["Jan 12: the crash on Mill Road", "Police report, p. 1"]] },
    { name: "Conflicts", rows: [["The repair log says Jan 8, and the driver says Jan 10", "Deposition, 23:4"], ["The police say 6:10 p.m., and the 911 log says 5:50", "Police report, p. 1"]] },
  ],
};

export const CONSENTS: Job = {
  file: "Orbit data room",
  steps: ["Clause search", "Consent table"],
  result: [
    { name: "Consent needed", rows: [["Harbor supply: a merger counts as an assignment", "§ 14.2"], ["Calder software: written consent before a sale", "§ 9.1"]] },
    { name: "Unclear", rows: [["Pine Rd services: covers assignment, and doesn’t mention a sale", "§ 11"]] },
  ],
};

const RENEWALS: Job = {
  file: "Harbor leases",
  steps: ["Dates by lease", "Deadline calendar"],
  result: [
    { name: "Deadlines", rows: [["88 Mill Rd: renewal notice due Mar 31, 2027", "§ 4.1"], ["12 Harbor St: renewal notice due Jul 4, 2029", "§ 3.2"]] },
    { name: "To verify", rows: [["Unit 4, Dock Ln: asks for “reasonable notice” with no date", "§ 5.1"]] },
  ],
};

export const AGREEMENT: Job = {
  file: "Employment agreement: Cole",
  steps: ["Key terms", "Enforceability flags"],
  result: [
    { name: "Flags", rows: [["Two-year non-compete with no set area [VERIFY]", "§ 8"], ["The company owns ideas from personal time [VERIFY]", "§ 10"]] },
    { name: "Key terms", rows: [["Salary of $142,000, with a bonus the company decides", "§ 3"], ["Either side can end it on 30 days’ notice", "§ 6"]] },
  ],
};

export const SEVERANCE: Job = {
  file: "Severance offer: Cole",
  steps: ["Terms and red flags", "Reply to employer"],
  result: [
    { name: "Red flags", rows: [["The release covers claims that come up after signing", "§ 4"], ["Payment isn’t due until 60 days after signing", "§ 2"]] },
    { name: "Reply", rows: [["“Could we limit the release to claims up to the signing date?”", ""], ["“We’d also like to ask for payment within 14 days.”", ""]] },
  ],
};

/** Run the workflow, then open each part of the result. */
export const runMoves = (...tabs: string[]): Move[] => [
  { say: "Run it on a file", click: ".f-run", hold: 900 },
  ...tabs.map((say, i) => ({ say, click: `.f-tabs button:nth-of-type(${i + 1})`, after: ".f-out[data-on]", hold: 2800 })),
];

export const LIMITS = {
  q: "How many files can one workflow read?",
  a: "It depends on how long they are, because there’s a limit on how much text fits in one run. If you reach it, Whitlock asks you to choose fewer files. For a big set, a review table is usually the better fit, because it reads each file on its own.",
};

export const AREA_CONTENT: Record<AreaSlug, PlatformContent> = {
  "personal-injury": {
    title: "AI for personal injury lawyers: records, bills and demands · Whitlock",
    description: "Whitlock helps personal injury firms read accident reports, put medical records in date order, add up bills and draft demand letters with sources.",
    h1: "AI for personal injury firms, from accident report to demand letter",
    lede: "An injury file is mostly reading, and it lands on your desk in pieces. Whitlock pulls out the facts, shows where each one came from and helps you draft the demand.",
    care: NO_REAL_RECORDS,
    demo: <WorkflowDemo job={ACCIDENT} />,
    moves: runMoves("See what helps", "See what hurts", "Plan next steps"),
    pointsTitle: "Help with the whole injury file",
    points: [
      { title: "Know the weak spots early", text: "The accident report summary lists facts that hurt your claim next to the ones that help. It’s kinder to find those before the adjuster does." },
      { clip: "gap", title: "See every visit in order", text: "Whitlock puts visits, injuries and bills on one timeline, and points out breaks in care of more than 30 days." },
      { clip: "missing", title: "Find records you never got", text: "It looks for clues, such as a referral with no follow-up visit, and drafts the letter asking for what’s missing. You send it yourself." },
      { clip: "duplicate", title: "Add up the specials", text: "Specials are the medical bills in a claim. Whitlock totals them by provider and marks possible duplicates for you to decide on." },
      { title: "Draft the demand in sections", text: "Work through one part of the letter at a time, with the records beside it and a note wherever a fact is missing." },
      { title: "Keep the filing deadline in view", text: "Enter the limitations date yourself, since the rules differ by state and claim. Your team gets reminders 180, 90, 30 and 7 days before." },
    ],
    second: {
      title: "Go from records to a demand",
      text: "Open a visit, look for records that never arrived, and read the letter with its sources. The client here is made up.",
      demo: <InjuryDemo />,
      moves: [
        { say: "Open a visit", click: ".i-rows button:nth-of-type(2)", hold: 2600 },
        { say: "Find missing records", click: ".i-tabs button:nth-of-type(2)", hold: 2600 },
        { say: "Read the demand", click: ".i-tabs button:nth-of-type(3)", hold: 2600 },
        { say: "Check a source", click: ".i-cite:nth-of-type(3)", hold: 2800 },
      ],
    },
    stepsTitle: "A good way to try it",
    steps: [
      { title: "Make up a small case", text: "Two or three short, invented records are plenty. You’ll learn more from a case where you already know the answers." },
      { title: "Run the accident report", text: "Compare the list of helpful and harmful facts with your own reading." },
      { title: "Build the timeline", text: "Start an injury case, add the records, and look first at anything marked “Check this”." },
      { title: "Draft one section", text: "Try the treatment section of the demand, then open each source to see how well it holds up." },
    ],
    photo: { src: associate, alt: "A woman in a teal blazer smiling at someone off camera" },
    faq: [
      REAL_RECORDS,
      { q: "Should I run a workflow or start an injury case?", a: "A workflow is handy for a short file, because you get a timeline and a letter in one go. For a full case, start an injury case instead. It keeps the records, bills, reminders and demand together as the file grows." },
      { q: "Is it for plaintiff or defense firms?", a: "The injury tools were made for plaintiff work, so they lead up to a demand letter. A defense team can still use the timeline and the bill totals to test a claim." },
      SCANS,
    ],
    related: ["medical-chronologies", "medical-specials", "settlement-demands"],
  },

  litigation: {
    title: "AI for litigators: depositions, discovery and chronologies · Whitlock",
    description: "Whitlock helps litigation teams summarize depositions, build case chronologies, draft discovery responses and find out who knew what, and when.",
    h1: "AI for litigation teams, from the complaint to the deposition",
    lede: "Cases turn on details buried in the file. Whitlock reads the documents, puts the events in order and shows you where the accounts don’t match.",
    demo: <WorkflowDemo job={CHRONOLOGY} />,
    moves: runMoves("Read the timeline", "Find the conflicts"),
    pointsTitle: "For the long middle of a case",
    points: [
      { title: "Conflicts between documents", text: "The chronology ends with a list of events your documents date or describe differently. Those are often good places to aim a question." },
      { clip: "timeline", title: "Who knew what, and when", text: "Whitlock puts events from every file in date order. Ask who knew something, and it points to the earliest file that shows it. The timeline exports to Word." },
      { title: "First drafts of discovery responses", text: "Add the requests and your client’s position. You’ll get suggested objections with a reason for each, and [CONFIRM] wherever a fact has to come from the client." },
      { title: "Outlines built on your goals", text: "Say what you need from a witness. The outline gives short questions, the exhibit to show and the admission you’re after." },
      { clip: "depo", title: "Admissions with page and line", text: "A long transcript turns into a list of admissions and follow-up questions, each with the place to find it again." },
      { clip: "draft", title: "Laid out for court", text: "Put a draft on standard court paper or California’s 28 numbered lines. The date and signature stay blank for you." },
    ],
    second: {
      title: "Get through a long transcript",
      text: "The summary goes topic by topic with page and line numbers, then lists admissions and what to ask next.",
      demo: <WorkflowDemo />,
      moves: runMoves("See admissions", "Plan next steps"),
    },
    stepsTitle: "From new case to first deposition",
    steps: [
      { title: "Break down the complaint", text: "See each claim, what supports it and a likely response date. The date is marked [VERIFY], so please check it against the court’s rules." },
      { title: "Load the documents", text: "Put them in a Vault, which is a private folder for the matter, and block anyone with a conflict." },
      { title: "Build the chronology", text: "Read the conflicts first. They tell you which documents need a closer look." },
      { title: "Prepare the witness outline", text: "Choose the documents about that witness and write down your goals. The clearer the goals, the more useful the questions." },
    ],
    photo: { src: citing, alt: "A smiling lawyer in a navy suit outside an office building" },
    faq: [
      { q: "Can I rely on the deadlines it gives me?", a: "Please don’t rely on them alone. Whitlock suggests the likely date and rule, then marks it [VERIFY]. Court rules, local rules and judges’ orders can all change the answer, so calendar the date only after you’ve checked it." },
      { q: "Does it decide which objections to make?", a: "No. It suggests objections that may fit, with a line of reasoning for each. You’ll want to drop the ones you can’t stand behind, since courts often dislike boilerplate." },
      { q: "Can I control who sees the case?", a: "Yes. You choose who can open a Vault, and an ethical wall can block anyone from a matter, admins included." },
      LIMITS,
    ],
    related: ["matter-intelligence", "work-product-drafting", "practice-workflows"],
  },

  corporate: {
    title: "AI for corporate lawyers: NDAs, diligence and closing · Whitlock",
    description: "Whitlock helps corporate lawyers review NDAs and purchase agreements, check contracts for change of control and build a diligence issues list.",
    h1: "AI for corporate lawyers, from the first NDA to the closing checklist",
    lede: "Deals move fast, and the contracts pile up. Whitlock reads them with you, flags the terms worth arguing about and shows the section behind each point.",
    demo: <WorkflowDemo job={CONSENTS} />,
    moves: runMoves("See who must consent", "Check the unclear one"),
    pointsTitle: "For every stage of the deal",
    points: [
      { clip: "redline", title: "NDAs with suggested edits", text: "Each risky term comes with a rating, a reason and wording you could send back. The ready-made version reads for the side receiving information, and you can change that." },
      { title: "Diligence with a focus", text: "Tell Whitlock what the client cares about most. It lists issues by risk, then names documents that seem to be missing from the data room." },
      { title: "A purchase agreement at a glance", text: "Get price, escrow, indemnity and closing conditions in one table, followed by the points a buyer should push back on." },
      { title: "What changed between drafts", text: "Compare two versions clause by clause, with a short memo on the differences that matter and what to ask for next." },
      { clip: "consent", title: "Consents you’ll need to chase", text: "The change of control check reads every contract in a Vault, then lists the ones that need consent before closing." },
      { clip: "closing", title: "Papers and a closing list", text: "Draft a set of deal papers from a term sheet, then track each signature, consent and filing the purchase agreement asks for." },
    ],
    second: {
      title: "Mark it up in Word",
      text: "Apply the fixes you agree with. Each one goes in as a tracked change with its reason in a comment.",
      demo: <WordDemo />,
      moves: [
        { say: "Apply a fix", click: ".d-issue:nth-child(2) .d-yes", hold: 2800 },
        { say: "Skip one", click: ".d-issue:nth-child(4) .d-do button:nth-of-type(2)", hold: 1700 },
        { say: "Apply the last", click: ".d-issue:nth-child(3) .d-yes", hold: 2800 },
      ],
    },
    stepsTitle: "Work through a data room",
    steps: [
      { title: "Add the data room", text: "Drop in the folder or a zip, and the files go into a Vault for the deal." },
      { title: "Check for consents", text: "Run the change of control check early, because waiting on someone else’s consent can hold up a closing." },
      { title: "Build the issues list", text: "Say what your client worries about, and read the high-risk items against the contracts themselves." },
      { title: "Keep the closing moving", text: "Open the closing checklist on the purchase agreement and mark items as they come in." },
    ],
    photo: { src: meeting, alt: "Two colleagues going over papers at a meeting table" },
    faq: [
      LIMITS,
      { q: "Can it review for the other side?", a: "Yes. The NDA review reads for the receiving party and the purchase agreement summary reads for the buyer. The steps are in plain English, so you can change who it works for and save your own version." },
      { q: "Will it find every change of control clause?", a: "We can’t promise that. These clauses hide in odd places and use different words, so please read the assignment and termination terms of your most important contracts yourself." },
    ],
    related: ["document-review-matrix", "redlining-and-matter-email", "work-product-drafting"],
  },

  "real-estate": {
    title: "AI for real estate lawyers: lease abstracts and renewals · Whitlock",
    description: "Whitlock helps real estate lawyers abstract leases, compare a portfolio, find renewal and notice dates, and draft tenant estoppel certificates.",
    h1: "AI for real estate lawyers, from lease abstracts to renewal dates",
    lede: "The answer is always somewhere in the lease. Whitlock finds it across one lease or a whole portfolio, and opens the page so you can read the clause yourself.",
    demo: <TableDemo />,
    moves: [
      { say: "Ask in the chat", click: ".r-up", hold: 1500 },
      { say: "Open a source", click: ".t-turn:nth-child(1) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(1)[data-done]", hold: 2600 },
      { say: "Ask a follow-up", click: ".r-up", hold: 1500 },
      { say: "Check that one too", click: ".t-turn:nth-child(2) tbody tr:nth-child(3) button", after: ".t-turn:nth-child(2)[data-done]", hold: 2600 },
    ],
    pointsTitle: "Less time hunting through leases",
    points: [
      { clip: "abstract", title: "A lease on one page", text: "The abstract lists rent, options, repairs, insurance and unusual clauses, with the section for each. If a term is missing, it says “Not stated”." },
      { title: "Every renewal date in one table", text: "Whitlock works out each notice deadline from the end date and sorts them by which comes first. Unclear ones are marked [VERIFY]." },
      { title: "A head start on estoppels", text: "An estoppel certificate is a tenant’s signed statement about where the lease stands. Give Whitlock the lease and the current rent, and it drafts one with brackets where it needs you." },
      { clip: "table", title: "One question for the portfolio", text: "Put the same question to every lease in a review table, then take the answers and quotes into Excel." },
      { clip: "reminder", title: "Reminders before key dates", text: "Track signed leases in a Vault, and Whitlock alerts the matter’s team 90, 30 and 7 days before a date it found." },
      { title: "Dates in your own calendar", text: "A private calendar link puts those dates next to your meetings, so you don’t have to remember to look." },
    ],
    second: {
      title: "Find the next date you can’t miss",
      text: "Run the renewal check on a Vault of leases. You’ll get the dates in order, and a list of the ones to check by hand.",
      demo: <WorkflowDemo job={RENEWALS} />,
      moves: runMoves("See the deadlines", "Check the unclear one"),
    },
    stepsTitle: "Take on a new portfolio",
    steps: [
      { title: "Gather the leases", text: "Add amendments too. A renewal date often changes in one, and Whitlock can only read what’s there." },
      { title: "Abstract one you know", text: "Start with a lease you’ve already read, so you can judge the result before you trust it with the rest." },
      { title: "Compare the set", text: "Ask about the terms your client cares about, and open the source on anything surprising." },
      { title: "Check the dates, then track them", text: "Read the clause behind each deadline before it goes on a calendar." },
    ],
    photo: { src: drafting, alt: "A lawyer in a striped blazer working on a laptop" },
    faq: [
      { q: "Can I trust the notice dates?", a: "Treat them as a first pass. Whitlock counts back from the end date it finds, and an amendment or an unusual clause can move that date. Please read the clause before you rely on it." },
      { q: "Can I change what goes in an abstract?", a: "Yes. The list of terms is written in the workflow’s step, so you can add your own, such as parking or signage, and save that version for the firm." },
      SCANS,
      LIMITS,
    ],
    related: ["document-review-matrix", "matter-intelligence", "practice-workflows"],
  },

  employment: {
    title: "AI for employment lawyers: agreements and severance · Whitlock",
    description: "Whitlock helps employment lawyers check agreements by state, review severance offers, draft the reply and test handbook policies against a rule.",
    h1: "AI for employment lawyers who review agreements, severance and handbooks",
    lede: "These documents look alike until one clause changes everything. Whitlock pulls out the terms, flags the ones to question and marks each point of law for you to check.",
    demo: <WorkflowDemo job={AGREEMENT} />,
    moves: runMoves("See the flags", "Read the key terms"),
    pointsTitle: "For the questions clients bring you",
    points: [
      { clip: "flags", title: "Flags that depend on the place", text: "Tell Whitlock where the employee works, because the rules on terms like non-competes differ so much from state to state. Points of law are marked [VERIFY] for you to check." },
      { clip: "wall", title: "Sensitive files, kept close", text: "Pay, health and complaints often sit in the same file. Choose who can open the matter, and block anyone who shouldn’t." },
      { clip: "reply", title: "Severance from the employee’s side", text: "See the payment, the release and the time to review, then the red flags. A short, polite reply to the employer comes with it." },
      { title: "A handbook put to the test", text: "Ask whether the handbook covers a new rule. Whitlock quotes the policies that apply, points out gaps and suggests wording." },
      { title: "Agreements side by side", text: "Put a set of agreements in a review table to see whose terms are different, and which page says so." },
      { title: "An update your client will read", text: "The client update workflow turns a document and your notes into an email that starts with the bottom line." },
    ],
    second: {
      title: "Review the offer, then answer it",
      text: "The severance workflow lists what’s wrong with the offer and drafts the email asking for changes.",
      demo: <WorkflowDemo job={SEVERANCE} />,
      moves: runMoves("See the red flags", "Read the reply"),
    },
    stepsTitle: "Review an agreement",
    steps: [
      { title: "Add the agreement", text: "Choose the file or paste in the text. Include any side letter, since it may change the terms." },
      { title: "Say where they work", text: "Use the state where the person does the job, which may differ from where the company is based." },
      { title: "Read the flags", text: "Open the section behind each one, and check every [VERIFY] against current law." },
      { title: "Send your advice", text: "Edit the draft until it sounds like you, and send it when you’re happy with it." },
    ],
    photo: { src: office, alt: "Four colleagues talking around a low table in a bright office" },
    faq: [
      { q: "Does it know the law in my state?", a: "It has general knowledge, and that can be out of date or wrong. Employment rules change often, so Whitlock marks points of law [VERIFY] and leaves the answer to you." },
      { q: "Can I use it for employers too?", a: "Yes. The severance review is written for the employee’s lawyer, and you can edit its steps to read for the employer. The agreement and handbook checks work for either side." },
      { q: "Is employee information kept private?", a: "You choose who can open the matter’s files, and an ethical wall can block anyone from it. Your content isn’t used to train AI models. It’s still wise to upload only what the job needs." },
    ],
    related: ["practice-workflows", "document-review-matrix", "redlining-and-matter-email"],
  },
};

/** The page that leads to all of them. */
export const AREAS_OVERVIEW: PlatformContent = {
  title: "AI for law firms by practice area · Whitlock",
  description: "See how Whitlock helps with personal injury, litigation, corporate, real estate and employment work, with workflows ready to run in each.",
  h1: "AI that knows what your kind of file needs",
  lede: "A lease and a deposition call for different questions. Whitlock comes with workflows for five practice areas, so you can start from steps that already fit the work and change them as you like.",
  demo: (
    <AreaDemo
      jobs={[
        { area: "Personal Injury", job: ACCIDENT },
        { area: "Litigation", job: CHRONOLOGY },
        { area: "Corporate", job: CONSENTS },
        { area: "Real Estate", job: RENEWALS },
        { area: "Employment", job: SEVERANCE },
      ]}
    />
  ),
  moves: [
    { say: "Pick an area", click: ".q-pick button:nth-of-type(2)", hold: 1200 },
    { say: "Run it on a file", click: ".f-run", hold: 900 },
    { say: "Find the conflicts", click: ".f-tabs button:nth-of-type(2)", after: ".f-out[data-on]", hold: 2800 },
    { say: "Try another area", click: ".q-pick button:nth-of-type(4)", hold: 1200 },
    { say: "Run that one", click: ".f-run", hold: 4200 },
  ],
  pointsTitle: "The same good habits in every area",
  points: [
    { clip: "depo", title: "Findings with a place to look", text: "Each point comes with its page, line or section, so you can read the words yourself before you rely on them." },
    { clip: "reminder", title: "Dates that stay in view", text: "Track signed contracts and leases in a Vault, and the matter’s team hears about key dates 90, 30 and 7 days ahead." },
    { clip: "wall", title: "Files kept inside the matter", text: "You choose who can open each one. An ethical wall can block anyone with a conflict, and that includes admins." },
  ],
  stepsTitle: "Start with one job",
  steps: [
    { title: "Pick work you do every week", text: "You already know what a good result looks like, so it’s easy to judge the first draft." },
    { title: "Run it on a file you know", text: "Choose one you’ve finished. You’ll soon see what Whitlock catches, and what it still needs from you." },
    { title: "Change the steps", text: "They’re written in plain English. Add the questions your firm always asks, and take out the ones it doesn’t." },
    { title: "Share it", text: "Your version is there for everyone at the firm, so the next person starts from it." },
  ],
  photo: { src: meeting, alt: "Two colleagues going over papers at a meeting table" },
  faq: [
    { q: "What if my practice area isn’t here?", a: "You can still use the rest of Whitlock, such as asking your files a question, review tables and drafting. We don’t have ready-made workflows for areas like family law, probate, bankruptcy or immigration, but you can build your own by describing the job." },
    { q: "Do I pay more for each practice area?", a: "No. The ready-made workflows for every area come with a new account, on every plan." },
    { q: "Does it know the law in my state?", a: "Please don’t count on it for that. Whitlock works from the files you give it, and the points of law it raises are there for you to check." },
    LIMITS,
    REAL_RECORDS,
  ],
  related: ["practice-workflows", "matter-intelligence", "document-review-matrix"],
};
