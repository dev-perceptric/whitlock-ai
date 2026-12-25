import { Plus } from "lucide-react";
import Link from "next/link";
import { PLAN_ORDER, PLANS, TRIAL_DAYS, type PlanId } from "@/lib/plans";
import { onApp } from "@/lib/site";
import court from "./drawings/court.svg";
import wall from "./drawings/wall.svg";
import { Features } from "./Features";
import { Film, WatchButton } from "./Film";
import { HOME_CLASS } from "./fonts";
import { GALLERY } from "./gallery";
import "./home.css";
import "./front.css";
import { Photo } from "./Photo";
import { SiteFoot } from "./SiteFoot";
import { SiteHead } from "./SiteHead";
import { Work } from "./Work";

const PROMISES = [
  { title: "No training on your files", text: "Your content isn’t used to train Anthropic’s models." },
  { title: "Your firm’s files are separate", text: "Other firms can’t see them. We test this on every change." },
  { title: "Private matters", text: "Block anyone from a client’s files, admins included." },
  { title: "A log of who did what", text: "Sign-ins, shares and downloads, kept for at least seven years." },
  { title: "Your own sign-in", text: "Google or Microsoft on Team. SAML single sign-on on Firm." },
  { title: "Take your files with you", text: "Export any time. Close your account and it’s deleted after 30 days." },
];

const BASE = PLANS[PLAN_ORDER[0]];
/** How much more AI a plan gives each person than the first plan does. */
const times = (id: PlanId) => PLANS[id].tokensPerSeat / BASE.tokensPerSeat;
const PLAN_NOTES: Record<PlanId, { who: string; also: string }> = {
  starter: { who: "For a small team", also: "Review tables and the Word add-in" },
  team: { who: "For a practice group", also: "Google and Microsoft sign-in" },
  firm: { who: "For the whole firm", also: "SAML sign-on and user sync" },
};

const FAQ = [
  { q: "What if it gets something wrong?", a: "It can, so check it. Chat answers and review tables link to the words they came from. When Whitlock can’t match a fact to the page, it says “Check this”. Have a lawyer read anything before it goes out." },
  { q: "Can I use real medical records?", a: "Please hold off for now. The medical privacy agreements aren’t in place yet, so use made-up records." },
  { q: "Which files can I add?", a: "PDF, Word, Excel, PowerPoint and email. Scanned pages need text recognition first." },
  { q: "What happens when the trial ends?", a: "There’s no card, so there’s no charge. You can still read and download your files." },
  { q: "Does it give legal advice?", a: "No. Whitlock is software that helps you prepare. The judgment stays with you." },
];

/** The front page, for people who aren’t signed in. */
export function HomePage() {
  const signup = onApp("/signup");
  return (
    <div className={`${HOME_CLASS} front`}>
      <SiteHead home />
      <main>
        <section className="f-top">
          <h1>AI that reads your legal files</h1>
          <p>Add your contracts or case files and ask a question. Whitlock answers, and shows you the sentence it used.</p>
          <div>
            <a href={signup} className="h-btn">Start free trial</a>
            <WatchButton />
          </div>
        </section>

        <Film />

        <Features />

        <Work />

        <section className="f-dark f-safe" id="safety">
          <div className="h-wrap">
            <div>
              <h2>Your clients’ files stay yours</h2>
              <Photo src={wall} alt="" />
              <Link href="/trust" className="f-more">How we protect them</Link>
            </div>
            <dl>
              {PROMISES.map((p) => (
                <div key={p.title}>
                  <dt>{p.title}</dt>
                  <dd>{p.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="h-wrap f-price" id="price">
          <h2>Try it free for {TRIAL_DAYS} days</h2>
          <p className="f-sub">No card needed. Prices are for each person, each month.</p>
          <ul>
            {PLAN_ORDER.map((id) => (
              <li key={id}>
                <h3>{PLANS[id].name}</h3>
                <p>{PLAN_NOTES[id].who}</p>
                <strong>${PLANS[id].pricePerSeat}</strong>
                <ul>
                  <li>{PLANS[id].storageGb.toLocaleString("en-US")} GB of files{id !== BASE.id && `, ${times(id)} times the AI use of ${BASE.name}`}</li>
                  <li>{PLAN_NOTES[id].also}</li>
                </ul>
              </li>
            ))}
          </ul>
          <Link href="/pricing" className="f-more">Compare the plans</Link>
        </section>

        <section className="h-wrap f-faq">
          <Photo src={GALLERY.answering.src} alt={GALLERY.answering.alt} />
          <div>
            <h2>Common questions</h2>
            {FAQ.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>{f.q}<Plus size={20} aria-hidden /></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="f-dark f-close">
          <div className="h-wrap">
            <Photo src={GALLERY.partner.src} alt={GALLERY.partner.alt} />
            <div>
              <Photo src={court} alt="" />
              <h2>See what’s in your files</h2>
              <a href={signup} className="h-btn f-pink">Start free trial</a>
            </div>
            <Photo src={GALLERY.associate.src} alt={GALLERY.associate.alt} />
          </div>
        </section>
      </main>
      <SiteFoot />
    </div>
  );
}
