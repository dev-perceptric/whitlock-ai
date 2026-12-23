import { ChevronDown } from "lucide-react";
import localFont from "next/font/local";
import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { PLAN_ORDER, PLANS, TRIAL_DAYS, TRIAL_PLAN } from "@/lib/plans";
import { TEMPLATES } from "@/lib/templates";
import { CAST } from "./cast";
import { Encore } from "./Encore";
import "./home.css";
import { Jobs } from "./Jobs";
import { OnePage } from "./OnePage";
import { Stage } from "./Stage";

const besley = localFont({ src: "./fonts/besley.woff2", weight: "400 900", variable: "--besley", display: "swap" });
const publicSans = localFont({ src: "./fonts/public-sans.woff2", weight: "100 900", variable: "--public-sans", display: "swap" });

const PROMISES = [
  { title: "Your files don’t train AI", text: "Whitlock uses Anthropic’s AI, and your content isn’t used to train their models." },
  { title: "Each firm is kept apart", text: "The database itself separates one firm’s files from another’s, and we test that on every change." },
  { title: "You decide who sees a matter", text: "An ethical wall keeps people with a conflict away from a case. Yours can block anyone, admins included." },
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
          <a href="#jobs">Workflows</a>
          <a href="#safety">Security</a>
          <a href="#price">Pricing</a>
          <Link href="/login">Sign in</Link>
          <Link href="/signup" className="h-btn small">Start free trial</Link>
        </nav>
      </header>
      <main>
        <Stage />

        <section className="h-band">
          <div className="h-wrap">
            <h2>It all starts with one page</h2>
            <p className="h-sub">Here&rsquo;s a made-up page from an emergency room. Pick a fact to see the words it came from.</p>
            <OnePage />
          </div>
        </section>

        <section className="h-wrap" id="jobs">
          <h2>{TEMPLATES.length} jobs, ready to run</h2>
          <p className="h-sub">A workflow is a set of steps Whitlock runs on your files. Start with one of these and change it to suit your firm, or build your own.</p>
          <Jobs />
        </section>

        <section className="h-wrap h-where">
          <div>
            <Drawing figure="clause" />
            <h2>Stay in Word</h2>
            <p>Ask about the clause you&rsquo;ve selected, or describe a change. Edits go in as tracked changes, so you can accept or reject each one.</p>
          </div>
          <div>
            <Drawing figure="mail" />
            <h2>Stay in Outlook</h2>
            <p>Save an email and its attachments to the right matter, or get a first draft of your reply. You press send.</p>
          </div>
        </section>

        <section className="h-wrap h-safe" id="safety">
          <div>
            <h2>Your clients trust you with their files. Here&rsquo;s how we look after them</h2>
            <p className="h-sub">The full list, with the companies we work with, is on our <Link href="/trust">security page</Link>.</p>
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

        <section className="h-band" id="price">
          <div className="h-wrap h-price">
            <div>
              <h2>From ${PLANS[PLAN_ORDER[0]].pricePerSeat} a month for each person</h2>
              <p className="h-sub">
                Try the {PLANS[TRIAL_PLAN].name} plan free for {TRIAL_DAYS} days. We don&rsquo;t ask for a card, so there&rsquo;s nothing to cancel.
              </p>
              <Link href="/signup" className="h-btn">Start free trial</Link>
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

        <Encore />
      </main>
      <footer className="h-foot">
        <div className="h-wrap">
          <nav aria-label="More">
            <Link href="/" className="h-brand">Whitlock</Link>
            <Link href="/pricing">Pricing</Link>
            <Link href="/trust">Security</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/login">Sign in</Link>
          </nav>
          <p>
            The people in these photos are from legal history. They have no connection with Whitlock. The photos come from the Library of Congress:{" "}
            {CAST.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ", "}
                <a href={c.photoHref} target="_blank" rel="noreferrer">{c.short}</a>
              </span>
            ))}
            .
          </p>
          <p>Whitlock is software, and it doesn&rsquo;t give legal advice. Please have a lawyer check its work.</p>
        </div>
      </footer>
    </div>
  );
}
