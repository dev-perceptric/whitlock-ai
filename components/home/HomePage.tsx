import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { OVERVIEW } from "@/components/platform/pages";
import { Process } from "@/components/platform/Process";
import type { FigureName } from "@/lib/hairline/figures";
import { PLAN_ORDER, PLANS, TRIAL_DAYS, type PlanId } from "@/lib/plans";
import { onApp } from "@/lib/site";
import { Closing } from "./Closing";
import wall from "./drawings/wall.svg";
import { Faq } from "./Faq";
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

const PROMISES: { title: string; text: string; figure: FigureName }[] = [
  { title: "No training on your content", figure: "prompt", text: "Your files and questions are not used to train AI models." },
  { title: "Separate firm data", figure: "settle", text: "Each firm’s data is kept separate, with automated tests on every change." },
  { title: "Ethical walls", figure: "padlock", text: "Restrict access to a matter for anyone in the firm, including administrators." },
  { title: "Audit logs", figure: "transcript", text: "Sign-ins, shares and downloads are recorded and kept for at least seven years." },
  { title: "Firm sign-in", figure: "badge", text: "Google and Microsoft sign-in on Team, and SAML single sign-on on Firm." },
  { title: "Control of your data", figure: "drawer", text: "Export your data at any time. It is deleted 30 days after a firm closes." },
];

const BASE = PLANS[PLAN_ORDER[0]];
/** How much more AI a plan gives each person than the first plan does. */
const times = (id: PlanId) => PLANS[id].tokensPerSeat / BASE.tokensPerSeat;
const PLAN_NOTES: Record<PlanId, { who: string; also: string }> = {
  starter: { who: "For small teams", also: "Review tables and the Word add-in" },
  team: { who: "For practice groups", also: "Google and Microsoft sign-in" },
  firm: { who: "For the entire firm", also: "SAML sign-on and user sync" },
};

const FAQ = [
  { q: "How do we verify an answer?", a: "Chat answers and review tables link to the supporting passage. When Whitlock cannot match a fact to its source, it marks the item for review. A lawyer should review all output before it is relied on." },
  { q: "Can Whitlock be used with real medical records?", a: "Not at present. The required medical privacy agreements are not yet in place, so use sample records only." },
  { q: "Which file types are supported?", a: "PDF, Word, Excel, PowerPoint and email. Scanned pages must first be processed with text recognition." },
  { q: "What happens when the trial ends?", a: "No credit card is required, so there is no charge. Your files remain available to read and download." },
  { q: "Does Whitlock provide legal advice?", a: "No. Whitlock is software that supports legal professionals, who remain responsible for their work." },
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
          <p>Whitlock helps law firms search documents, compare contracts and prepare drafts, with chat answers linked to their sources.</p>
          <div>
            <a href={signup} className="h-btn">Start free trial</a>
            <WatchButton />
          </div>
        </section>

        <Film />

        <Features />

        <section className="h-wrap p-how">
          <h2>How Whitlock works</h2>
          <Process steps={OVERVIEW.how} outcome={OVERVIEW.outcome} />
        </section>

        <Work />

        <section className="f-dark f-safe" id="safety">
          <div className="h-wrap">
            <div>
              <h2>Security for client information</h2>
              <Photo src={wall} alt="" />
              <Link href="/trust" className="f-more">Review our security measures</Link>
            </div>
            <dl>
              {PROMISES.map((p) => (
                <div key={p.title}>
                  <dt><Drawing figure={p.figure} flush />{p.title}</dt>
                  <dd>{p.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="h-wrap f-price" id="price">
          <h2>Plans for firms of every size</h2>
          <p className="f-sub">Prices are per person, per month. Every plan begins with a {TRIAL_DAYS}-day free trial, with no credit card required.</p>
          <ul>
            {PLAN_ORDER.map((id) => (
              <li key={id}>
                <h3>{PLANS[id].name}</h3>
                <p>{PLAN_NOTES[id].who}</p>
                <strong>${PLANS[id].pricePerSeat}</strong>
                <ul>
                  <li>{PLANS[id].storageGb.toLocaleString("en-US")} GB of storage{id !== BASE.id && `, ${times(id)} times the AI usage of ${BASE.name}`}</li>
                  <li>{PLAN_NOTES[id].also}</li>
                </ul>
              </li>
            ))}
          </ul>
          <Link href="/pricing" className="f-more">Compare plans</Link>
        </section>

        <section className="h-wrap f-faq">
          <Photo src={GALLERY.answering.src} alt={GALLERY.answering.alt} />
          <div>
            <h2>Frequently asked questions</h2>
            <Faq items={FAQ} open />
          </div>
        </section>

        <Closing title="See Whitlock in action" />
      </main>
      <SiteFoot />
    </div>
  );
}
