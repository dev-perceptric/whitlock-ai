import { ArrowUpRight, MessageCircleQuestion, MonitorPlay, Tag } from "lucide-react";
import Link from "next/link";
import { PLAN_VIEWS } from "@/lib/plan-details";
import { Steps } from "@/components/platform/Steps";
import { TRIAL_DAYS } from "@/lib/plans";
import { onApp } from "@/lib/site";
import { Areas } from "./Areas";
import { Closing } from "./Closing";
import { Eyebrow } from "./Eyebrow";
import { Faq } from "./Faq";
import { Figures } from "./Figures";
import { Film } from "./Film";
import { HOME_CLASS } from "./fonts";
import { Hero } from "./Hero";
import "./home.css";
import "./front.css";
import { Included } from "./Included";
import { Plans } from "./Plans";
import { Product } from "./Product";
import { Reading } from "./Reading";
import { Safety } from "./Safety";
import { SiteFoot } from "./SiteFoot";
import { SiteHead } from "./SiteHead";
import { Tools } from "./Tools";
import { Versus } from "./Versus";

const FAQ = [
  { q: "How do we verify an answer?", a: "Chat answers and review tables link to the supporting passage. When Whitlock cannot match a fact to its source, it marks the item for review. A lawyer should review all output before it is relied on." },
  { q: "Can Whitlock be used with real medical records?", a: "Not at present. The required medical privacy agreements are not yet in place, so use sample records only." },
  { q: "Which file types are supported?", a: "PDF, Word, Excel, PowerPoint and email. Scanned pages must first be processed with text recognition." },
  { q: "What happens when the trial ends?", a: "No credit card is required, so there is no charge. Your files remain available to read and download." },
  { q: "Does Whitlock provide legal advice?", a: "No. Whitlock is software that supports legal professionals, who remain responsible for their work." },
];

const STEPS = [
  { title: "Add your files", text: "Drop in PDFs, Word files, spreadsheets, email or a whole zip. Up to 5,000 files at a time go into one Vault for the matter." },
  { title: "Give Whitlock the work", text: "Ask a question, put 20 questions to every contract, or run a ready-made NDA review, deposition summary or lease abstract." },
  { title: "Check, edit, export", text: "Open the quote on its original page. Correct what you want, then download the work for Word or Excel." },
];

/** The front page, for people who aren’t signed in. */
export function HomePage() {
  const signup = onApp("/signup");
  return (
    <div className={`${HOME_CLASS} front`}>
      <SiteHead home />
      <main>
        <Hero />
        <Tools />

        {/* The button at the end stays at the bottom of the window until this part of the page has gone by. */}
        <div className="f-long">
          <Steps title="From a pile of files to finished work in three steps" steps={STEPS} />
          <Product />
          <section className="f-show">
            <Eyebrow icon={MonitorPlay}>Demo</Eyebrow>
            <h2>Watch one matter go from question to draft</h2>
            <Film />
          </section>
          <Areas />
          <Versus />
          <Safety />
          <Figures />
          <a href={signup} className="h-btn f-float">Start free trial<ArrowUpRight size={15} aria-hidden /></a>
        </div>

        <section className="h-wrap f-price" id="price">
          <Eyebrow icon={Tag}>Pricing</Eyebrow>
          <h2>Plans and pricing.</h2>
          <p className="f-sub">Prices are per person, per month. Every plan begins with a {TRIAL_DAYS}-day free trial, with no credit card required.</p>
          <Plans plans={PLAN_VIEWS} signup={signup} heading="h3" />
          <div className="q-both">
            <h3>Included in every plan</h3>
            <p className="f-sub">Every plan provides the full Whitlock workspace. Plans differ only in AI usage, storage, sign-in and administration.</p>
            <Included />
          </div>
          <Link href="/pricing" className="h-btn plain small">Compare plans in detail<ArrowUpRight size={14} aria-hidden /></Link>
        </section>

        <section className="h-wrap f-faq">
          <div>
            <Eyebrow icon={MessageCircleQuestion}>Questions</Eyebrow>
            <h2>Frequently asked questions.</h2>
          </div>
          <div><Faq items={FAQ} open /></div>
        </section>

        <Reading />
        <Closing title="Try Whitlock on one of your matters" />
      </main>
      <SiteFoot />
    </div>
  );
}
