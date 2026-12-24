import { Check, Download, FileText, Landmark } from "lucide-react";
import type { ReactNode } from "react";
import { Typed } from "./demos/Typed";

type SceneProps = { beat: number };
/** `beats` is how long each step stays up, in milliseconds. A scene draws one more step than that: its last frame. */
export type Tile = { title: string; text: string; link: string; to: string; shows: string; beats: number[]; Scene: (p: SceneProps) => ReactNode };

/** Marks a part of a scene as showing from this beat on. The styles do the moving. */
const from = (beat: number, start: number) => ({ "data-on": beat >= start || undefined });

function AskScene({ beat }: SceneProps) {
  return (
    <div className="k-ask">
      <p className="k-bubble" {...from(beat, 1)}>What happens if we miss the renewal date?</p>
      <p className="k-reply" {...from(beat, 2)}>The lease renews for <b>five more years</b>. Notice is due 180 days before it ends. <i {...from(beat, 3)}>1</i></p>
      <div className="k-sheet" {...from(beat, 3)}>
        <span><FileText size={14} /> Office lease, page 9</span>
        <h4>12. Renewal</h4>
        <p><mark {...from(beat, 4)}>This Lease renews for five years unless Tenant gives notice at least 180 days before the Expiration Date.</mark></p>
        <p>Rent during a renewal term is set under Section 4.</p>
      </div>
    </div>
  );
}

function RedlineScene({ beat }: SceneProps) {
  return (
    <div className="k-red">
      <div className="k-sheet" data-on>
        <h4>9. Limit of Liability</h4>
        <p>
          Provider&rsquo;s total liability shall not exceed the fees paid in the{" "}
          <span className="k-cut" {...from(beat, 1)} data-cut={beat >= 3 || undefined}>three (3) months</span>{" "}
          <ins {...from(beat, 3)}>twelve (12) months</ins> before the claim.
        </p>
      </div>
      <div className="k-card" {...from(beat, 2)}>
        <span>Your playbook</span>
        <b>The cap should cover at least 12 months of fees.</b>
        <em data-done={beat >= 3 || undefined}>{beat >= 3 ? <><Check size={15} /> Fixed</> : "Fix it"}</em>
      </div>
      <p className="k-chip" {...from(beat, 4)}><Download size={15} /> Redline ready for Word</p>
    </div>
  );
}

const LEASES = [
  { name: "12 Harbor St", ends: "2029", early: "Yes" },
  { name: "88 Mill Rd", ends: "2027", early: "No" },
  { name: "Unit 4, Dock Ln", ends: "2031", early: "After year five" },
  { name: "7 Station Sq", ends: "2028", early: "If it’s sold" },
];

function TableScene({ beat }: SceneProps) {
  return (
    <div className="k-table">
      <p className="k-bubble" data-on>Which leases can end early?</p>
      <table>
        <thead><tr><th>Lease</th><th>Ends</th><th>Early exit</th></tr></thead>
        <tbody>
          {LEASES.map((l, i) => (
            <tr key={l.name} data-pick={(i === 2 && beat >= 5) || undefined}>
              <td>{l.name}</td>
              <td><span {...from(beat, i + 1)}>{l.ends}</span></td>
              <td><span {...from(beat, i + 1)}>{l.early}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="k-card" {...from(beat, 5)}>
        <span>Unit 4, Dock Ln, page 9</span>
        <p>&ldquo;Landlord may end this Lease after the fifth year on 12 months&rsquo; notice.&rdquo;</p>
      </div>
    </div>
  );
}

const PLEADING = ["SUPERIOR COURT OF CALIFORNIA", "COUNTY OF LOS ANGELES", "", "MARIA REYES,", "          Plaintiff,", "     v.", "HARBOR LANE FREIGHT LLC,", "          Defendant.", "", "     The complaint states a claim, and", "two witnesses saw the light turn red."];
const FIRST_LINE = 8;
const EDIT = "two witnesses saw the light turn red.";

function DraftScene({ beat }: SceneProps) {
  return (
    <div className="k-draft">
      <div className="k-tools"><span><b>B</b></span><span><i>I</i></span><em data-press={beat >= 3 || undefined}><Landmark size={15} /> Court format</em></div>
      <div className="k-sheet k-plain" data-on={beat < 4 || undefined}>
        <h4>Opposition to Motion to Dismiss</h4>
        <p>The complaint states a claim, and <span className="k-typed" data-on={beat >= 1 || undefined}>{beat === 1 ? <Typed text={EDIT} /> : EDIT}</span></p>
        <p>The motion should be denied.</p>
      </div>
      <ol className="k-sheet k-plead" start={FIRST_LINE} {...from(beat, 4)}>
        {PLEADING.map((t, i) => <li key={i} data-mid={i < 2 || undefined}><span>{t}</span></li>)}
      </ol>
    </div>
  );
}

const TESTIMONY = [
  { at: "42:6", text: "Q. Where was your phone?" },
  { at: "42:7", text: "A. I was on a call when the light changed.", hit: true },
  { at: "42:8", text: "Q. Were you holding it?" },
];

function DepoScene({ beat }: SceneProps) {
  return (
    <div className="k-depo">
      <div className="k-sheet" data-on>
        <span><FileText size={14} /> Deposition of T. Marsh, 212 pages</span>
        {TESTIMONY.map((t) => <p key={t.at}><i>{t.at}</i>{t.hit ? <mark {...from(beat, 1)}>{t.text}</mark> : t.text}</p>)}
      </div>
      <div className="k-card" data-on>
        <span>Admissions</span>
        <p {...from(beat, 2)}>He was on a call at the time. <i>42:7</i></p>
        <p {...from(beat, 3)}>He was driving about 40. <i>38:14</i></p>
        <span {...from(beat, 4)}>Follow up</span>
        <p {...from(beat, 4)}>Ask for his phone records.</p>
      </div>
    </div>
  );
}

// The same made-up case as the full injury demo, so the numbers agree.
const BILLS = [
  { when: "Mar 2", what: "Emergency room", cost: 4180 },
  { when: "Apr 19", what: "Orthopedics", cost: 420 },
  { when: "Apr 28", what: "MRI", cost: 2150 },
  { when: "Jul 8", what: "Steroid injection", cost: 3400 },
];
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

function DemandScene({ beat }: SceneProps) {
  const total = BILLS.slice(0, beat).reduce((sum, b) => sum + b.cost, 0);
  return (
    <div className="k-demand">
      <ul>
        {BILLS.map((b, i) => <li key={b.when} {...from(beat, i + 1)}><span>{b.when}</span><b>{b.what}</b><span>{usd(b.cost)}</span></li>)}
        <li data-on><b>Total billed</b><b>{usd(total)}</b></li>
      </ul>
      <div className="k-sheet" {...from(beat, 5)}>
        <h4>Demand letter</h4>
        <p>Ms. Reyes needed a steroid injection <i>4</i> after therapy gave only partial relief. Her treatment to date comes to <mark {...from(beat, 6)}>{usd(BILLS.reduce((sum, b) => sum + b.cost, 0))}</mark>.</p>
      </div>
    </div>
  );
}

export const TILES: Tile[] = [
  {
    title: "Answers you can check",
    text: "Ask about your files the way you’d ask a colleague. Each answer links to the page it came from and highlights the words, so you can check it before you rely on it.",
    link: "Try three sample contracts",
    to: "#ask",
    shows: "A question about a lease renewal, the answer, and the lease page with the matching sentence highlighted.",
    beats: [700, 1300, 1700, 900],
    Scene: AskScene,
  },
  {
    title: "Contract redlines",
    text: "Whitlock checks a contract against your playbook, which is your firm’s list of terms you accept. It suggests new wording, and the fixes you keep go into Word as tracked changes.",
    link: "See a contract come back marked up",
    to: "#hand-over",
    shows: "A three month liability cap is flagged against the firm’s playbook and changed to twelve months.",
    beats: [900, 1100, 1700, 1500],
    Scene: RedlineScene,
  },
  {
    title: "Answers from every file",
    text: "Ask one question in the chat and get an answer from each file, side by side. For a bigger set, build a review table that your team can check and take into Excel.",
    link: "Compare four leases",
    to: "#compare",
    shows: "A question in the chat fills in a table with the end date and early exit terms of four leases, then opens the quote behind one answer.",
    beats: [700, 600, 600, 600, 900],
    Scene: TableScene,
  },
  {
    title: "Drafts you can edit and file",
    text: "Fix the wording right on the page, and your changes save as you type. When it’s ready, add your court’s caption and layout, including California’s numbered pleading paper.",
    link: "Edit a draft and format it",
    to: "#drafts",
    shows: "A sentence is typed into a draft, then the draft turns into numbered California pleading paper.",
    beats: [900, 2100, 900, 700],
    Scene: DraftScene,
  },
  {
    title: "Deposition summaries",
    text: "Turn a long transcript into admissions and follow-up questions. Page and line numbers sit next to the testimony, so you can find it again when you need it in a motion.",
    link: "Run a summary",
    to: "#depositions",
    shows: "A line of testimony is highlighted and listed as an admission with its page and line.",
    beats: [900, 1000, 1000, 1000],
    Scene: DepoScene,
  },
  {
    title: "Demand letters",
    text: "Bring in records and bills, and Whitlock builds the timeline, adds up the costs and drafts the letter for you to approve. Please use made-up records for now.",
    link: "Follow one injury case",
    to: "#injury",
    shows: "Four medical bills add up to $10,150, and the total goes into a demand letter.",
    beats: [600, 600, 600, 600, 800, 1000],
    Scene: DemandScene,
  },
];
