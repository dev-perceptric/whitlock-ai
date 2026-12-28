import type { FigureName } from "./hairline/figures";
import { LANGUAGES } from "./languages";
import { GRACE_DAYS, PLAN_ORDER, PLANS, tokenCount, TRIAL_DAYS, TRIAL_PEOPLE, TRIAL_PLAN, type Feature, type PlanId } from "./plans";
import { platformPath } from "./platform";
import { TEMPLATES } from "./templates";

// What each plan gives a firm, in the words the homepage and the pricing page show.
// Numbers and plan features come from plans.ts, so the pages cannot drift from what the app enforces.

const count = (n: number) => n.toLocaleString("en-US");

const FIRST = PLANS[PLAN_ORDER[0]];
const LAST = PLANS[PLAN_ORDER[PLAN_ORDER.length - 1]];
const has = (id: PlanId, f: Feature) => PLANS[id].features.includes(f);

export type Spec = { label: string; value: string; note: string; /** How much of the largest plan this is, from 0 to 1. */ share?: number };
export type PlanView = { id: PlanId; name: string; blurb: string; price: number; tokens: number; figure: FigureName; trial: boolean; specs: Spec[] };

const FIGURE: Record<PlanId, FigureName> = { starter: "folder", team: "binder", firm: "people" };

function signIn(id: PlanId): Spec {
  if (has(id, "saml")) return { label: "Sign-in", value: "SAML single sign-on", note: "In addition to Google, Microsoft and email. Administrators can require it." };
  return { label: "Sign-in", value: "Google, Microsoft or email", note: "Administrators can require two-step sign-in." };
}

function planView(id: PlanId): PlanView {
  const p = PLANS[id];
  const more = p.tokensPerSeat / FIRST.tokensPerSeat;
  return {
    id,
    name: p.name,
    blurb: p.blurb,
    price: p.pricePerSeat,
    tokens: p.tokensPerSeat,
    figure: FIGURE[id],
    trial: id === TRIAL_PLAN,
    specs: [
      { label: "AI usage", value: `${tokenCount(p.tokensPerSeat)} tokens`, note: `Per person, each month${more > 1 ? `. ${more} times ${FIRST.name}` : ""}.`, share: p.tokensPerSeat / LAST.tokensPerSeat },
      { label: "File storage", value: `${count(p.storageGb)} GB`, note: "For the entire firm.", share: p.storageGb / LAST.storageGb },
      signIn(id),
      has(id, "scim")
        ? { label: "User management", value: "SCIM user sync", note: "Members are added and removed through your identity provider." }
        : { label: "User management", value: "Email invitations", note: "Invite members and assign them a role." },
      has(id, "audit_export")
        ? { label: "Audit log", value: "Search and export", note: "Kept for at least seven years. Download it as a CSV file." }
        : { label: "Audit log", value: "Search in Whitlock", note: "Kept for at least seven years." },
    ],
  };
}

export const PLAN_VIEWS = PLAN_ORDER.map(planView);

/** A line in the comparison. Without values, every plan includes it. */
export type Row = { label: string; note: string; values?: Record<PlanId, string | boolean> };
export type Group = { name: string; figure?: FigureName; href?: string; care?: string; rows: Row[] };

const each = (value: (id: PlanId) => string | boolean) => Object.fromEntries(PLAN_ORDER.map((id) => [id, value(id)])) as Record<PlanId, string | boolean>;
const withFeature = (f: Feature) => each((id) => has(id, f));

/** Where the plans differ. */
export const DIFFERENCES: Group[] = [
  {
    name: "Usage and storage",
    rows: [
      { label: "AI usage", note: "Tokens per person each month, shared across the firm", values: each((id) => tokenCount(PLANS[id].tokensPerSeat)) },
      { label: "File storage", note: "For the entire firm", values: each((id) => `${count(PLANS[id].storageGb)} GB`) },
      { label: "Single file size", note: "Zip archives can be up to 5 GB", values: each(() => "200 MB") },
      { label: "Files per upload", note: "Within the plan’s storage", values: each(() => "5,000") },
    ],
  },
  {
    name: "Sign-in and administration",
    rows: [
      { label: "Two-step sign-in", note: "Administrators can require it for the whole firm" },
      { label: "Google and Microsoft sign-in", note: "Members use their work account", values: withFeature("oidc_sso") },
      { label: "SAML single sign-on", note: "Connect your firm’s identity provider", values: withFeature("saml") },
      { label: "Required single sign-on", note: "Members must sign in through the firm’s provider", values: withFeature("require_sso") },
      { label: "SCIM user sync", note: "Members are added and removed automatically", values: withFeature("scim") },
      { label: "Audit log", note: "Searchable, and kept for at least seven years" },
      { label: "Audit log export", note: "Download the log as a CSV file", values: withFeature("audit_export") },
    ],
  },
];

/** What every plan includes. */
export const INCLUDED: Group[] = [
  {
    name: "Matter search",
    figure: "files",
    href: platformPath("matter-intelligence"),
    rows: [
      { label: "Chat with cited sources", note: "Select a citation to open the document at the cited page" },
      { label: "Vaults for matter files", note: "PDF, Word, Excel, PowerPoint, text and email" },
      { label: "Quote verification", note: "Quotations that cannot be located in the file are flagged" },
      { label: "Facts and chronology", note: "People, dates and events, with their sources" },
      { label: "Public legal sources", note: "Web, SEC filings, EU law, the US Code and federal regulations" },
    ],
  },
  {
    name: "Review tables",
    figure: "table",
    href: platformPath("document-review-matrix"),
    rows: [
      { label: "Up to 20 questions", note: "Each question is asked of every document in the table" },
      { label: "Quotes and page numbers", note: "Verify each answer against the original document" },
      { label: "Team review", note: "Assign documents, comment, and mark each as verified or flagged" },
      { label: "Questions about the table", note: "For example, which contracts have no liability cap" },
      { label: "Export to Excel or CSV", note: "The Excel file includes a sheet of sources" },
    ],
  },
  {
    name: "Document drafting",
    figure: "letter",
    href: platformPath("work-product-drafting"),
    rows: [
      { label: "Drafts from matter files", note: "Prepare a document and revise it in the editor" },
      { label: "Edits as tracked changes", note: "Download suggested revisions to a contract for Word" },
      { label: "Court formatting", note: "Standard court paper and California’s 28-line format" },
      { label: "Clause library", note: "Approved clauses, with guidance on their use" },
      { label: "Deal documents", note: "Closing checklists, disclosure schedules and board consents" },
    ],
  },
  {
    name: "Workflows",
    figure: "workflow",
    href: platformPath("practice-workflows"),
    rows: [
      { label: `${TEMPLATES.length} ready-made workflows`, note: "Contracts, litigation, real estate, employment and injury" },
      { label: "Custom workflows", note: "Describe a task, and Whitlock proposes the steps" },
      { label: "Up to 10 steps each", note: "Written in plain English and open to edits" },
      { label: "Analysis across a Vault", note: "Selected workflows read every document in a matter" },
      { label: "Import and export", note: "Share a workflow as a file, without firm information" },
    ],
  },
  {
    name: "Word and Outlook",
    figure: "nda",
    href: platformPath("redlining-and-matter-email"),
    rows: [
      { label: "Word add-in", note: "Word 2021 or later, Microsoft 365 and Word for the web" },
      { label: "Playbook review", note: "Compare a contract with the terms your firm accepts" },
      { label: "Tracked changes in Word", note: "With the reason for each edit recorded in a comment" },
      { label: "Outlook add-in", note: "Save messages and attachments to the matter" },
      { label: "Central deployment", note: "Installed firm-wide by a Microsoft 365 administrator" },
    ],
  },
  {
    name: "Injury cases",
    figure: "timeline",
    href: platformPath("medical-chronologies"),
    care: "Medical privacy agreements are not yet in place. Use sample or de-identified records only.",
    rows: [
      { label: "Medical chronologies", note: "Visits by date, with the provider, quote and page" },
      { label: "Missing records", note: "Gaps in care, and referrals without a visit" },
      { label: "Medical specials", note: "Charges by provider, with possible duplicates flagged" },
      { label: "Demand letters", note: "Five sections that cite the supporting records" },
      { label: "Limitations reminders", note: "180, 90, 30 and 7 days before the date you enter" },
    ],
  },
  {
    name: "Matters and clients",
    figure: "thread",
    rows: [
      { label: "Matter teams", note: "Files, threads and review tables in one place" },
      { label: "Client Spaces", note: "Share work with clients, who do not need a paid seat" },
      { label: "Key dates", note: "Contract dates, with reminders before they fall due" },
      { label: "Document translation", note: `${Object.keys(LANGUAGES).length} languages, including French, German and Spanish` },
      { label: "Work handover", note: "Reassign matters and Vaults when a member leaves" },
    ],
  },
  {
    name: "Security and control",
    figure: "vault",
    href: "/trust",
    rows: [
      { label: "Ethical walls", note: "Exclude any person from a matter, including administrators" },
      { label: "Legal holds and retention", note: "Prevent deletion, or schedule it after a matter closes" },
      { label: "AI usage reports", note: "Usage by matter, person and type of work" },
      { label: "Full data export", note: "Files, threads, review tables and the audit log in one archive" },
      { label: "Your own Anthropic key", note: "Anthropic bills the firm directly, and the plan’s AI allowance does not apply" },
    ],
  },
];

export const BILLING_FACTS: { title: string; text: string; figure: FigureName }[] = [
  { title: "Free trial", figure: "calendar", text: `The trial provides ${TRIAL_DAYS} days of the ${PLANS[TRIAL_PLAN].name} plan for up to ${TRIAL_PEOPLE} people. No credit card is required.` },
  { title: "After the trial", figure: "clock", text: "There is no automatic charge. Your files remain available to read and download, and you can choose a plan to continue working. If you choose a plan early, you keep your remaining free days." },
  { title: "Seats", figure: "badge", text: "Each member of the firm is one seat. The number adjusts when a member joins or leaves, and the charge is prorated." },
  { title: "Clients and guests", figure: "mailbox", text: "People invited to a Space do not use a paid seat. Their AI usage counts toward the firm’s allowance." },
  { title: "AI allowance", figure: "coins", text: "The allowance is shared by everyone in the firm and renews on the first day of each month." },
  { title: "Reaching the allowance", figure: "switches", text: "AI requests stop until the next month, or until you upgrade. Your files remain available." },
  { title: "Failed payments", figure: "letter", text: `You have ${GRACE_DAYS} days to update your card. After that, the account is read-only until payment is received.` },
  { title: "Cancellation", figure: "folder", text: "You can cancel at any time and keep access until the end of the month you have paid for. After that, your files remain available to read and download." },
];
