import { Bell, CalendarCheck, Check, FileText, Lock, Mail, Send, Table2, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import { Typed } from "@/components/home/demos/Typed";
import { TILES } from "@/components/home/scenes";

type SceneProps = { beat: number };
/** `beats` is how long each step stays up, in milliseconds. A scene draws one more step than that: its last frame. */
type Clip = { shows: string; beats: number[]; Scene: (p: SceneProps) => ReactNode };

const from = (beat: number, start: number) => ({ "data-on": beat >= start || undefined });
const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

type RowProps = { beat: number; at: number; name: ReactNode; end?: ReactNode; tone?: "good" | "look" | "stop"; until?: ReactNode; cut?: boolean };

/** A line in a list. Its right-hand side turns up at beat `at`, and `until` holds the place before that. */
function Row({ beat, at, name, end, tone, until, cut }: RowProps) {
  const on = beat >= at;
  return <li data-cut={cut || undefined}><b>{name}</b><em data-tone={on ? tone : undefined} key={String(on)}>{on ? end : until}</em></li>;
}

// The files come in any order. Once they're read, the events slide into date order.
const EVENTS = [
  { when: "Jan 12", what: "The crash on Mill Road", file: "Police report", place: 2 },
  { when: "Jan 8", what: "Driver reports soft brakes", file: "Repair log", place: 0 },
  { when: "Jan 20", what: "Truck is repaired", file: "Invoice", place: 3 },
  { when: "Jan 9", what: "Manager delays the repair", file: "Email", place: 1 },
];

function TimelineScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="v-label">{beat >= 2 ? "In date order" : "As the files came in"}</p>
      <ul className="v-sort">
        {EVENTS.map((e, i) => (
          <li key={e.when} style={{ transform: `translateY(${beat >= 2 ? e.place * 100 : i * 100}%)` }} data-hit={(beat >= 3 && e.place === 1) || undefined}>
            <i>{e.when}</i><span><b>{e.what}</b>{e.file}</span>
          </li>
        ))}
      </ul>
      <p className="k-chip" {...from(beat, 3)}><Check size={15} /> Known three days before the crash</p>
    </div>
  );
}

function ReminderScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet" data-on><span><FileText size={14} /> 88 Mill Rd, section 4.1</span><p><mark {...from(beat, 1)}>Tenant shall give notice nine months before the Expiration Date.</mark></p></div>
      <ol className="v-line" data-step={Math.max(0, beat - 1)}>
        {["90 days", "30 days", "7 days", "Notice due"].map((t, i) => <li key={t} {...from(beat, i + 2)}><i>{i < 3 ? <Bell size={15} /> : <CalendarCheck size={15} />}</i>{t}</li>)}
      </ol>
      <p className="k-chip" {...from(beat, 5)}><CalendarCheck size={15} /> In your own calendar too</p>
    </div>
  );
}

function ConsentScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="v-label">Looking for change of control</p>
      <ul className="v-list">
        <Row beat={beat} at={1} name="Harbor supply" end="Consent needed" tone="look" until="Reading" />
        <Row beat={beat} at={2} name="Orbit lease" end="None found" tone="good" until="Reading" />
        <Row beat={beat} at={3} name="Pine Rd services" end="Unclear" tone="look" until="Reading" />
      </ul>
      <div className="k-card" {...from(beat, 4)}><span>Harbor supply, section 14.2</span><p>&ldquo;A merger of Supplier is an assignment that needs Customer&rsquo;s consent.&rdquo;</p></div>
    </div>
  );
}

function MissingScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <ul className="v-list">
        <Row beat={beat} at={0} name="Mar 2, emergency room" end="In the file" tone="good" />
        <Row beat={beat} at={0} name="Apr 19, orthopedics" end="In the file" tone="good" />
        <Row beat={beat} at={1} name="MRI ordered Apr 19" end="No result" tone="look" until="..." />
      </ul>
      <div className="k-sheet v-letter" {...from(beat, 2)}><span><Mail size={14} /> To Coast Imaging</span><p>{beat === 2 ? <Typed text="Please send the MRI images and report for the visit ordered on April 19." /> : "Please send the MRI images and report for the visit ordered on April 19."}</p></div>
      <p className="k-chip" {...from(beat, 3)}><Send size={15} /> Ready for you to send</p>
    </div>
  );
}

function DuplicateScene({ beat }: SceneProps) {
  const out = beat >= 3;
  return (
    <div className="v-flow">
      <ul className="v-list v-bills">
        <Row beat={beat} at={0} name="Emergency room" end={usd(4180)} />
        <Row beat={beat} at={0} name="Orthopedics, Apr 19" end={usd(420)} />
        <Row beat={beat} at={0} name="Orthopedics, Apr 19" end={usd(420)} cut={out} />
        <Row beat={beat} at={0} name="MRI" end={usd(2150)} />
      </ul>
      <div className="k-card" {...from(beat, 1)}><span>Possible duplicate</span><b>Same provider, date and amount</b><p className="v-pick"><em data-press={beat >= 2 || undefined}>Leave out</em><em>Keep both</em></p></div>
      <p className="v-sum"><b>Total billed</b><b key={String(out)}>{usd(out ? 6750 : 7170)}</b></p>
    </div>
  );
}

function EmailScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet v-mail" data-on data-away={beat >= 2 || undefined}><span><Mail size={14} /> From Dana Cole</span><h4>Signed lease and floor plan</h4><p>Both are attached. Can you check the repair clause?</p></div>
      <p className="v-label">Harbor lease matter</p>
      <ul className="v-list">
        <Row beat={beat} at={2} name="Email from Dana Cole" end="Saved" tone="good" until="" />
        <Row beat={beat} at={3} name="Signed lease.pdf" end="Saved" tone="good" until="" />
        <Row beat={beat} at={4} name="Floor plan.pdf" end="Saved" tone="good" until="" />
      </ul>
    </div>
  );
}

function WallScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="v-label"><Lock size={15} /> Reyes matter</p>
      <ul className="v-list">
        <Row beat={beat} at={1} name="A. Chen, partner" end="Can open" tone="good" until="..." />
        <Row beat={beat} at={2} name="S. Patel, paralegal" end="Can open" tone="good" until="..." />
        <Row beat={beat} at={3} name="J. Ortiz, associate" end="Blocked" tone="stop" until="..." />
        <Row beat={beat} at={4} name="M. Webb, admin" end="Blocked" tone="stop" until="..." />
      </ul>
      <div className="k-card" {...from(beat, 5)}><span>Ethical wall</span><b>Being an admin doesn&rsquo;t get you past it.</b></div>
    </div>
  );
}

const ASK = "Could we limit the release to claims up to the signing date?";

function ReplyScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet" data-on><span><FileText size={14} /> Severance offer, section 4</span><p>Employee releases all claims, <mark {...from(beat, 1)}>including claims that arise after signing.</mark></p></div>
      <div className="k-card" {...from(beat, 2)}><span>Red flag</span><b>It gives up claims nobody knows about yet.</b></div>
      <div className="k-sheet v-letter" {...from(beat, 3)}><span><Mail size={14} /> Draft reply</span><p>{beat === 3 ? <Typed text={ASK} /> : ASK}</p></div>
    </div>
  );
}

const JOB = "Check a lease for repair costs, then write the client a short note.";

function BuildScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="k-bubble" data-on>{beat === 0 ? <Typed text={JOB} /> : JOB}</p>
      <ol className="v-steps">
        {["Find the repair clauses", "List who pays for what", "Write the client note"].map((s, i) => <li key={s} {...from(beat, i + 1)}><i>{i + 1}</i>{s}</li>)}
      </ol>
      <p className="k-chip" {...from(beat, 4)}><Workflow size={15} /> Saved for the whole firm</p>
    </div>
  );
}

function ConfirmScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet v-big" data-on>
        <h4>2. Injuries and treatment</h4>
        <p>An MRI showed a disc herniation at L4&#8209;L5 <i className="v-cite">3</i>. Ms. Reyes was away from work for {beat >= 2 ? <ins>three weeks</ins> : <mark {...from(beat, 1)}>[CONFIRM: time off work]</mark>}.</p>
      </div>
      <p className="k-chip" {...from(beat, 3)}><Check size={15} /> Section approved</p>
      <ul className="v-list"><Row beat={beat} at={3} name="Sections approved" end="2 of 5" tone="good" until="1 of 5" /></ul>
    </div>
  );
}

function VerifyScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="v-label"><Table2 size={15} /> Vendor contracts, liability cap</p>
      <ul className="v-list">
        <Row beat={beat} at={1} name="Orbit supply, $50,000" end="Verified" tone="good" until="To check" />
        <Row beat={beat} at={2} name="Pine Rd, 12 months of fees" end="Verified" tone="good" until="To check" />
        <Row beat={beat} at={3} name="Calder software, no cap" end="Flagged" tone="look" until="To check" />
      </ul>
      <p className="k-chip" {...from(beat, 4)}><Table2 size={15} /> Excel file, with the sources</p>
    </div>
  );
}

function AbstractScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet" data-on>
        <span><FileText size={14} /> Harbor St lease, 42 pages</span>
        <p><mark {...from(beat, 1)}>Base Rent is $18,400 a month.</mark> <mark {...from(beat, 2)}>The Term ends December 31, 2029.</mark> <mark {...from(beat, 3)}>Tenant repairs the heating system.</mark></p>
      </div>
      <ul className="v-list">
        <Row beat={beat} at={1} name="Rent" end="$18,400 a month" until="" />
        <Row beat={beat} at={2} name="Ends" end="Dec 31, 2029" until="" />
        <Row beat={beat} at={3} name="Heating repairs" end="Tenant" until="" />
        <Row beat={beat} at={4} name="Parking" end="Not stated" tone="look" until="" />
      </ul>
    </div>
  );
}

function ClosingScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="v-label">Closing checklist, Orbit</p>
      <ul className="v-list">
        <Row beat={beat} at={1} name="Board approval" end="Done" tone="good" until="Received" />
        <Row beat={beat} at={2} name="Officer’s certificate" end="Done" tone="good" until="Received" />
        <Row beat={beat} at={3} name="Landlord’s consent" end="Received" tone="good" until="Requested" />
        <Row beat={beat} at={0} name="Escrow deposit" end="Open" tone="look" />
      </ul>
      <div className="k-card" {...from(beat, 4)}><span>Still open, section 2.4</span><p>&ldquo;At Closing, Buyer shall deposit $250,000 with the Escrow Agent.&rdquo;</p></div>
    </div>
  );
}

function GapScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="v-label">Visits after the crash</p>
      <ol className="v-steps v-visits">
        {[["Mar 2", "Emergency room"], ["Mar 9", "Family doctor"], ["41 days", "No visits on file"], ["Apr 19", "Orthopedics"]].map(([when, what], i) => <li key={when} data-gap={i === 2 || undefined} {...from(beat, i === 2 ? 4 : i === 3 ? 3 : i + 1)}><i>{when}</i>{what}</li>)}
      </ol>
      <p className="k-chip" {...from(beat, 5)}><Bell size={15} /> Worth asking your client about</p>
    </div>
  );
}

function CheckScene({ beat }: SceneProps) {
  const fixed = beat >= 3;
  return (
    <div className="v-flow">
      <ul className="v-list"><Row beat={beat} at={1} name={<>Orthopedics, <span key={String(fixed)}>{fixed ? "$420" : "$240"}</span></>} end={fixed ? "Checked by you" : "Check this"} tone={fixed ? "good" : "look"} until="Reading" /></ul>
      <div className="k-sheet" {...from(beat, 2)}><span><FileText size={14} /> Clinic statement, page 1</span><p>Date of service 04/19. <mark {...from(beat, 2)}>Office visit $420.00</mark></p><p>Thank you for choosing Bayside.</p></div>
      <p className="k-chip" {...from(beat, 3)}><Check size={15} /> Your fix is kept</p>
    </div>
  );
}

function FlagsScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="k-bubble" data-on>She works in Ohio.</p>
      <ul className="v-list">
        <Row beat={beat} at={1} name="Two-year non-compete" end="[VERIFY]" tone="look" until="Reading" />
        <Row beat={beat} at={2} name="Pay and title" end="No flag" tone="good" until="Reading" />
        <Row beat={beat} at={3} name="Ideas made at home" end="[VERIFY]" tone="look" until="Reading" />
      </ul>
      <div className="k-card" {...from(beat, 4)}><span>Non-compete, section 8</span><b>No area is given. Check how Ohio treats that.</b></div>
    </div>
  );
}

function ConflictScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet" data-on><span><FileText size={14} /> Repair log, page 2</span><p><mark {...from(beat, 2)}>Jan 8.</mark> Driver reports soft brakes.</p></div>
      <div className="k-sheet" {...from(beat, 1)}><span><FileText size={14} /> Deposition, 23:4</span><p>A. I told them on <mark {...from(beat, 2)}>the tenth.</mark></p></div>
      <ul className="v-list"><Row beat={beat} at={3} name="Brakes reported" end="Jan 8 or Jan 10" tone="look" until="..." /></ul>
      <p className="k-chip" {...from(beat, 4)}><Table2 size={15} /> On the conflicts list</p>
    </div>
  );
}

const ANSWER = "Overbroad in time. We’ll produce the truck’s repair records from 2024 on, and we’re holding back older ones.";

function ObjectionScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet" data-on><span>Request 4</span><p>All documents about <mark {...from(beat, 1)}>any vehicle you have ever owned.</mark></p></div>
      <ul className="v-list"><Row beat={beat} at={1} name="Overbroad" end="Suggested" tone="look" until="..." /></ul>
      <div className="k-sheet v-letter" {...from(beat, 2)}><span>Draft response</span><p>{beat === 2 ? <Typed text={ANSWER} /> : ANSWER} {beat >= 3 && <b>[CONFIRM: dates]</b>}</p></div>
    </div>
  );
}

function TermsScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <div className="k-sheet" data-on><span><FileText size={14} /> Purchase agreement, 68 pages</span><p>Buyer shall pay <mark {...from(beat, 1)}>$4,200,000 at Closing</mark>, less <mark {...from(beat, 2)}>$420,000 held in escrow for 18 months.</mark></p></div>
      <ul className="v-list">
        <Row beat={beat} at={1} name="Price" end="$4.2 million" until="" />
        <Row beat={beat} at={2} name="Escrow" end="10%, 18 months" until="" />
        <Row beat={beat} at={3} name="Cap on claims" end="10% of price" until="" />
        <Row beat={beat} at={4} name="Basket" end="Not stated" tone="look" until="" />
      </ul>
    </div>
  );
}

function RiskScene({ beat }: SceneProps) {
  return (
    <div className="v-flow">
      <p className="v-label">Orbit data room, by risk</p>
      <ul className="v-list">
        <Row beat={beat} at={1} name="License ends on a sale" end="High" tone="stop" until="Reading" />
        <Row beat={beat} at={1} name="Guaranty never released" end="High" tone="stop" until="Reading" />
        <Row beat={beat} at={2} name="Supply contract unsigned" end="Medium" tone="look" until="Reading" />
        <Row beat={beat} at={3} name="Logo renewal due" end="Low" tone="good" until="Reading" />
      </ul>
      <div className="k-card" {...from(beat, 4)}><span>Seems to be missing</span><b>The 2025 insurance certificates</b></div>
    </div>
  );
}

const [ask, redline, table, draft, depo, demand] = TILES;

/** Every short scene the Platform and practice-area pages can play. The first six come from the homepage. */
export const CLIPS = {
  ask, redline, table, draft, depo, demand,
  timeline: { shows: "Four events from different files slide into date order, and one stands out.", beats: [900, 900, 1100], Scene: TimelineScene },
  reminder: { shows: "A notice clause in a lease turns into reminders 90, 30 and 7 days ahead.", beats: [700, 900, 600, 600, 700], Scene: ReminderScene },
  consent: { shows: "Three contracts are read for change of control terms, and one needs consent.", beats: [700, 700, 700, 900], Scene: ConsentScene },
  missing: { shows: "An MRI was ordered but has no result, so a letter asking for it is drafted.", beats: [900, 1200, 2300], Scene: MissingScene },
  duplicate: { shows: "Two matching bills are marked, one is left out, and the total drops to $6,750.", beats: [900, 1400, 700], Scene: DuplicateScene },
  email: { shows: "An email and its two attachments are saved to a matter as three files.", beats: [1000, 500, 500, 500], Scene: EmailScene },
  wall: { shows: "Two people can open a matter, and an associate and an admin are blocked by an ethical wall.", beats: [600, 600, 700, 700, 900], Scene: WallScene },
  reply: { shows: "A broad release is flagged in a severance offer, and a reply asking for a change is typed.", beats: [700, 1000, 1200, 2000], Scene: ReplyScene },
  build: { shows: "A job described in one sentence turns into a workflow with three steps.", beats: [2200, 600, 600, 700], Scene: BuildScene },
  confirm: { shows: "A missing fact in a demand letter is filled in, and the section is approved.", beats: [900, 1400, 1100], Scene: ConfirmScene },
  verify: { shows: "Three contracts are checked one at a time. Two are verified and one is flagged.", beats: [800, 700, 700, 900], Scene: VerifyScene },
  abstract: { shows: "Key terms are picked out of a lease and listed. Parking isn’t stated.", beats: [700, 900, 900, 900], Scene: AbstractScene },
  closing: { shows: "Items on a closing checklist are ticked off, and an escrow deposit is still open.", beats: [700, 700, 700, 900], Scene: ClosingScene },
  gap: { shows: "Visits fill in by date, and a 41 day gap between two of them is pointed out.", beats: [600, 600, 600, 900, 900], Scene: GapScene },
  check: { shows: "A bill amount is marked Check this, compared with the statement and corrected.", beats: [900, 1300, 1300], Scene: CheckScene },
  flags: { shows: "Terms in an employment agreement are read for one state, and two are marked to verify.", beats: [800, 700, 700, 900], Scene: FlagsScene },
  conflict: { shows: "A repair log and a deposition give different dates, and the pair goes on a conflicts list.", beats: [800, 900, 800, 800], Scene: ConflictScene },
  objection: { shows: "A broad request gets a suggested objection and a typed draft response, with a note to confirm dates.", beats: [900, 900, 3000], Scene: ObjectionScene },
  terms: { shows: "Price and escrow are picked out of a purchase agreement and listed. The basket isn’t stated.", beats: [700, 900, 800, 800], Scene: TermsScene },
  risk: { shows: "Issues from a data room are rated high, medium or low, and a missing document is named.", beats: [700, 700, 700, 900], Scene: RiskScene },
} satisfies Record<string, Clip>;

export type ClipName = keyof typeof CLIPS;
