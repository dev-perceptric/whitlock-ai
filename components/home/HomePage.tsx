import { ChevronDown } from "lucide-react";
import localFont from "next/font/local";
import Link from "next/link";
import { PLAN_ORDER, PLANS, TRIAL_DAYS, TRIAL_PLAN } from "@/lib/plans";
import { onApp } from "@/lib/site";
import { TEMPLATES } from "@/lib/templates";
import { Encore } from "./Encore";
import { FirstDay } from "./FirstDay";
import "./home.css";
import { Jobs } from "./Jobs";
import { AskDemo } from "./demos/AskDemo";
import { Guide, type Move } from "./demos/Guide";
import { People } from "./People";
import { Photo } from "./Photo";
import meeting from "./photos/meeting.webp";
import { Shows } from "./Shows";

const besley = localFont({ src: "./fonts/besley.woff2", weight: "400 900", variable: "--besley", display: "swap" });
const publicSans = localFont({ src: "./fonts/public-sans.woff2", weight: "100 900", variable: "--public-sans", display: "swap" });

const ASK_MOVES: Move[] = [
  { say: "Ask a question", click: ".a-next button:nth-of-type(1)", hold: 3600 },
  { say: "Open a source", click: ".a-answer li:nth-child(2) button", hold: 2400 },
  { say: "Read the exact words", click: ".a-answer li:nth-child(3) button", hold: 2400 },
  { say: "Ask another", click: ".a-next button:nth-of-type(3)", hold: 4200 },
];

const PROMISES = [
  { title: "Your files don’t train AI", text: "Whitlock uses Anthropic’s AI, and your content isn’t used to train their models. Your firm can bring its own Anthropic key too." },
  { title: "Each firm is kept apart", text: "The database itself separates one firm’s files from another’s, and we test that on every change." },
  { title: "You decide who sees a matter", text: "An ethical wall keeps people with a conflict away from a case. Yours can block anyone, admins included." },
  { title: "You can see what happened", text: "Every sign-in, file action and share goes in a log you can search and export. We keep it for at least seven years." },
  { title: "Sign-in your IT team will like", text: "Turn on two-step sign-in, or have everyone use the firm’s own Google, Microsoft or single sign-on account." },
  { title: "You can always leave", text: "Export everything whenever you like. If you close your account, your data is deleted after 30 days." },
];

const FAQ = [
  {
    q: "Can I use it with real medical records?",
    a: "Please hold off for now. We’re still putting the medical privacy agreements in place. Until they’re ready, it’s best to try Whitlock with made-up records, or with ones that have the patient’s details taken out.",
  },
  {
    q: "What if it gets something wrong?",
    a: "It can, so we built it to be checked. Answers link to the page they came from. When Whitlock can’t match a date, an amount or a quote to the page, it marks the fact “Check this”. Please have a lawyer read anything before it goes out.",
  },
  {
    q: "Is it only for injury cases?",
    a: `No. Injury cases have the most tools today, and there are ${TEMPLATES.length} ready-made workflows that also cover contracts, leases, employment and litigation. You can build your own too.`,
  },
  {
    q: "Which files can I add?",
    a: "PDF, Word, Excel, PowerPoint and email files all work. Scanned pages need to have text on them, so run those through text recognition (often called OCR) first.",
  },
  {
    q: "What happens when the trial ends?",
    a: "You’re never charged by surprise, because we don’t ask for a card to start. Your files stay readable and downloadable, and you can pick a plan when you’re ready.",
  },
  {
    q: "Does Whitlock give legal advice?",
    a: "No. Whitlock is software, and it helps you prepare your work. The judgment stays with you.",
  },
];

/** The front page, for people who aren’t signed in. */
export function HomePage() {
  return (
    <div className={`home ${besley.variable} ${publicSans.variable}`}>
      <header className="h-head">
        <Link href="/" className="h-brand">Whitlock</Link>
        <nav aria-label="Main">
          <a href="#what">What it does</a>
          <a href="#safety">Security</a>
          <a href="#jobs">Workflows</a>
          <a href="#price">Pricing</a>
          <a href={onApp("/login")}>Sign in</a>
          <a href={onApp("/signup")} className="h-btn small">Start free trial</a>
        </nav>
      </header>
      <main>
        <section className="h-top">
          <h1>AI for law firms that reads your files and drafts your documents</h1>
          <p className="h-lede">
            Ask questions about a case, compare contracts, mark up drafts in Word and write demand letters. Answers link to the page they came from, so you can check them.
          </p>
          <div className="h-cta">
            <a href={onApp("/signup")} className="h-btn">Start free trial</a>
            <span>{TRIAL_DAYS} days free. No card needed.</span>
          </div>
          <Guide moves={ASK_MOVES}><AskDemo /></Guide>
          <p className="h-note">This is the sample you&rsquo;ll find in a new account. Click inside it to try it yourself.</p>
        </section>

        <Shows />

        <People />

        <FirstDay />

        <section className="h-wrap h-safe" id="safety">
          <div>
            <h2>Your clients trust you with their files. Here&rsquo;s how we look after them</h2>
            <p className="h-sub">The full list, with the companies we work with, is on our <Link href="/trust">security page</Link>.</p>
            <Photo src={meeting} alt="Two colleagues going over papers at a meeting table" />
          </div>
          <dl>
            {PROMISES.map((p) => (
              <div key={p.title}>
                <dt>{p.title}</dt>
                <dd>{p.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="h-wrap" id="jobs">
          <h2>{TEMPLATES.length} workflows for the work you do most</h2>
          <p className="h-sub">A workflow is a set of steps Whitlock runs on your files. Pick your kind of work, then change a workflow to suit your firm or build your own.</p>
          <Jobs />
        </section>

        <section className="h-band" id="price">
          <div className="h-wrap h-price">
            <div>
              <h2>From ${PLANS[PLAN_ORDER[0]].pricePerSeat} a month for each person</h2>
              <p className="h-sub">
                Try the {PLANS[TRIAL_PLAN].name} plan free for {TRIAL_DAYS} days. We don&rsquo;t ask for a card, so there&rsquo;s nothing to cancel.
              </p>
              <a href={onApp("/signup")} className="h-btn">Start free trial</a>
            </div>
            <ul>
              {PLAN_ORDER.map((id) => (
                <li key={id}>
                  <b>{PLANS[id].name}</b>
                  <span>{PLANS[id].blurb}</span>
                  <strong>${PLANS[id].pricePerSeat}</strong>
                </li>
              ))}
              <li><Link href="/pricing">Compare the plans</Link></li>
            </ul>
          </div>
        </section>

        <section className="h-wrap h-faq">
          <h2>Good things to ask</h2>
          <div>
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}<ChevronDown size={18} aria-hidden /></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <Encore signup={onApp("/signup")} />
      </main>
      <footer className="h-foot">
        <div className="h-wrap">
          <nav aria-label="More">
            <Link href="/" className="h-brand">Whitlock</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/trust">Security</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <a href={onApp("/login")}>Sign in</a>
          </nav>
          <p>
            The people in the photos are from two free photo libraries,{" "}
            <a href="https://burst.shopify.com" target="_blank" rel="noreferrer">Burst</a> and{" "}
            <a href="https://nappy.co" target="_blank" rel="noreferrer">Nappy</a>. They aren’t Whitlock customers.
          </p>
          <p>Whitlock is software, and it doesn&rsquo;t give legal advice. Please have a lawyer check its work.</p>
        </div>
      </footer>
    </div>
  );
}
