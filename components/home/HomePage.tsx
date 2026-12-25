import Link from "next/link";
import { WorksWith } from "@/components/demo/WorksWith";
import { Drawing } from "@/components/Drawing";
import { OVERVIEW } from "@/components/platform/pages";
import { Process } from "@/components/platform/Process";
import type { FigureName } from "@/lib/hairline/figures";
import { PLAN_VIEWS } from "@/lib/plan-details";
import { TRIAL_DAYS } from "@/lib/plans";
import { onApp } from "@/lib/site";
import { Closing } from "./Closing";
import wall from "./drawings/wall.svg";
import { Faq } from "./Faq";
import { Features } from "./Features";
import { Film, WatchButton } from "./Film";
import { HOME_CLASS } from "./fonts";
import { GALLERY } from "./gallery";
import { Included } from "./Included";
import "./home.css";
import "./front.css";
import { Photo } from "./Photo";
import { Plans } from "./Plans";
import { SiteFoot } from "./SiteFoot";
import { SiteHead } from "./SiteHead";
import { Work } from "./Work";

const PROMISES: { title: string; text: string; figure: FigureName }[] = [
  { title: "No training on your content", figure: "prompt", text: "Your files and questions are not used to train AI models." },
  { title: "Separate firm data", figure: "settle", text: "Each firm’s data is kept separate. Automated tests confirm it on every change to Whitlock." },
  { title: "Ethical walls", figure: "padlock", text: "Close a matter to anyone in the firm, including administrators." },
  { title: "Audit logs", figure: "transcript", text: "Sign-ins, shares and downloads are recorded, and the record is kept for at least seven years." },
  { title: "Firm sign-in", figure: "badge", text: "Google and Microsoft on every plan, and SAML single sign-on on Firm." },
  { title: "Control of your data", figure: "drawer", text: "Export your data at any time. It is deleted 30 days after a firm closes." },
];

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
          <h1>The AI workspace for law firms</h1>
          <p>Whitlock searches your files, compares your contracts and prepares your drafts. Chat answers link to the passages behind them, so your lawyers can verify the work before they rely on it.</p>
          <div>
            <a href={signup} className="h-btn">Start free trial</a>
            <WatchButton />
          </div>
        </section>

        <Film />

        <Features />

        <WorksWith />

        <section className="h-wrap p-how">
          <h2>How Whitlock works</h2>
          <Process steps={OVERVIEW.how} outcome={OVERVIEW.outcome} />
        </section>

        <Work />

        <section className="f-dark f-safe" id="safety">
          <div className="h-wrap">
            <div>
              <h2>Security for client information</h2>
              <p className="f-word">Confidentiality is a professional duty. Whitlock is designed to help your firm keep it.</p>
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
          <h2>Plans and pricing</h2>
          <p className="f-sub">Prices are per person, per month. Every plan begins with a {TRIAL_DAYS}-day free trial, with no credit card required.</p>
          <Plans plans={PLAN_VIEWS} signup={signup} heading="h3" />
          <div className="q-both">
            <h3>Included in every plan</h3>
            <p className="f-sub">Every plan provides the full Whitlock workspace. Plans differ only in AI usage, storage, sign-in and administration.</p>
            <Included />
          </div>
          <Link href="/pricing" className="f-more">Compare plans in detail</Link>
        </section>

        <section className="h-wrap f-faq">
          <Photo src={GALLERY.answering.src} alt={GALLERY.answering.alt} />
          <div>
            <h2>Frequently asked questions</h2>
            <Faq items={FAQ} open />
          </div>
        </section>

        <Closing title="Try Whitlock at your firm" />
      </main>
      <SiteFoot />
    </div>
  );
}
