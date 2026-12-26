import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/LegalPage";
import { BACKUP_DAYS, COMPANY, COMPANY_ADDRESS, DELETE_DAYS, LEGAL_UPDATED, NOTICE_DAYS, REFUND_DAYS, SECURITY_EMAIL, SUPPORT_EMAIL } from "@/lib/company";
import { GRACE_DAYS, PLANS, TRIAL_DAYS, TRIAL_PLAN } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Terms of service · Whitlock",
  description: "The terms between your firm and Whitlock: your content, confidentiality, AI output, fees, refunds, liability and how to end the service.",
};

const mail = (to: string) => <a href={`mailto:${to}`}>{to}</a>;

const SECTIONS: LegalSection[] = [
  {
    id: "agreement",
    title: "About these terms",
    body: (
      <>
        <p>These terms are an agreement between {COMPANY} (&ldquo;Whitlock&rdquo;, &ldquo;we&rdquo;) and the firm, company or other organization that signs up (&ldquo;you&rdquo;, &ldquo;your firm&rdquo;). They cover the Whitlock website, web app, and Word and Outlook add-ins.</p>
        <p>By creating a workspace, joining one or using Whitlock, you accept these terms. If you accept them for an organization, you confirm that you have the authority to do so.</p>
        <p>Whitlock is for professional use. It is not offered to consumers, or to anyone under 18.</p>
        <p>If your firm has signed a separate agreement with us, that agreement applies wherever it conflicts with these terms.</p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Accounts and users",
    body: (
      <>
        <p>Your firm&rsquo;s owners and administrators decide who can join, what each person can see, and which features are on. Your firm is responsible for what its members do in Whitlock, and for the guests it invites to a Space.</p>
        <p>Each account is for one person. Keep sign-in details private, give accurate information, and remove people who should no longer have access. Tell us at once at {mail(SECURITY_EMAIL)} if you believe an account has been misused.</p>
        <p>Guests may use a Space only for the matter it was shared for, and must follow the parts of these terms that apply to their use.</p>
      </>
    ),
  },
  {
    id: "content",
    title: "Your content",
    body: (
      <>
        <p>&ldquo;Your content&rdquo; means the files, emails, questions, instructions and other material that your firm and its guests put into Whitlock, and the answers, drafts, tables and other output Whitlock produces from them.</p>
        <p>Your content belongs to your firm. As between us, we claim no ownership of it, and we assign to you any rights we may have in the output.</p>
        <p>You allow us, and the companies that help us run Whitlock, to store, copy and process your content only as needed to provide the service, keep it secure, support you and comply with the law. This permission ends when the content is deleted, including from backups.</p>
        <p><strong>We do not use your content to train AI models, and we do not allow the companies that process it for us to do so.</strong></p>
        <p>You are responsible for having the right to put your content into Whitlock and for using it lawfully.</p>
      </>
    ),
  },
  {
    id: "confidentiality",
    title: "Confidentiality and privilege",
    body: (
      <>
        <p>We treat your content as confidential. We use it only as these terms allow, protect it with reasonable care, and share it only with people and companies who need it to provide the service and who are bound to protect it.</p>
        <p>Our staff look at your content only to solve a problem you have reported, to protect the service, or when the law requires it. We keep a record of that access.</p>
        <p>Putting material into Whitlock is not meant to waive attorney-client privilege, work product protection or any similar protection. We do not claim that privilege, and we will not argue that you gave it up by using Whitlock.</p>
        <p>If a court or authority orders us to disclose your content, we will tell you before we respond, unless the law forbids it, so that you can object. We will disclose only what is required.</p>
        <p>You agree to keep our non-public information, such as security documents, confidential in the same way. These duties do not cover information that is public, was already known, or was developed or received independently.</p>
      </>
    ),
  },
  {
    id: "ai-output",
    title: "AI output",
    body: (
      <>
        <p><strong>Whitlock uses AI, and AI makes mistakes. Output can be wrong, incomplete or out of date, and can cite or describe a source incorrectly.</strong></p>
        <p>A qualified person must review output before anyone relies on it. In particular, read every cited case, statute and document at its source before you send, sign or file anything that depends on it, and confirm every date and deadline yourself.</p>
        <p>Output may not be unique. Other customers may receive similar results from similar questions.</p>
      </>
    ),
  },
  {
    id: "legal-advice",
    title: "Legal advice and professional duties",
    body: (
      <>
        <p>We are a software company, not a law firm. Whitlock does not give legal advice, and using it does not create an attorney-client relationship with us.</p>
        <p>Lawyers who use Whitlock remain responsible for their own work and professional duties. These include deciding whether a tool suits a matter, protecting client confidences, supervising others, telling clients or obtaining their consent where the rules require it, and following each court&rsquo;s rules on the use of AI.</p>
      </>
    ),
  },
  {
    id: "health",
    title: "Medical and regulated data",
    body: (
      <>
        <p>We do not yet offer a business associate agreement under the US health privacy law, HIPAA. Until we have signed one with your firm, do not put protected health information into Whitlock. Use sample or de-identified records only.</p>
        <p>If another law requires a specific agreement before a type of data may be shared with a provider like us, write to {mail(SUPPORT_EMAIL)} before you upload it.</p>
      </>
    ),
  },
  {
    id: "acceptable-use",
    title: "Acceptable use",
    body: (
      <>
        <p>You may not use Whitlock to:</p>
        <ul>
          <li>break the law, or violate anyone&rsquo;s rights or privacy</li>
          <li>upload malware, or content you have no right to use</li>
          <li>mislead a court, client or other person, including by presenting unreviewed output as checked work</li>
          <li>reach data that is not yours, or test or bypass our security without our written consent</li>
          <li>overload the service, or get around plan limits or the number of seats</li>
          <li>resell Whitlock, copy it, reverse engineer it, or use it to build a competing product or train an AI model</li>
        </ul>
        <p>You must also follow our AI provider&rsquo;s <a href="https://www.anthropic.com/legal/aup" target="_blank" rel="noopener noreferrer">usage policy</a>, and applicable export control and sanctions laws.</p>
      </>
    ),
  },
  {
    id: "other-services",
    title: "Connected services and public sources",
    body: (
      <>
        <p>You can connect other services, such as Google Drive, Microsoft 365, iManage or NetDocuments. When you do, you allow Whitlock to exchange data with them for you. Your agreement with each provider covers its service, and we are not responsible for it.</p>
        <p>If your firm adds its own Anthropic key, your agreement with Anthropic covers that AI use, and Anthropic bills you directly.</p>
        <p>Whitlock can search public sources of case law, legislation and company filings, and the web. We do not control these sources and cannot promise that they are complete, correct or current.</p>
      </>
    ),
  },
  {
    id: "fees",
    title: "Trial, fees and renewal",
    body: (
      <>
        <p><strong>Trial.</strong> A new firm receives {TRIAL_DAYS} days of the {PLANS[TRIAL_PLAN].name} plan at no charge, and no credit card is required. The trial does not become a paid plan by itself. When it ends, your files remain available to read and download, and new work resumes once you choose a plan.</p>
        <p><strong>Paid plans.</strong> You pay in advance each month for every member of your firm, at the price shown when you subscribe. Payments are handled by Stripe. <strong>Your plan renews each month, and your payment method is charged, until you cancel.</strong></p>
        <p><strong>Seats.</strong> The number of seats follows the number of members. When someone joins or leaves during the month, the difference is added to or credited on your next invoice.</p>
        <p><strong>Plan limits.</strong> Each plan includes an amount of AI use and storage, described on the <Link href="/pricing">pricing page</Link>. When you reach a limit, the related feature pauses until the next month, or until you upgrade or free up space.</p>
        <p><strong>Taxes.</strong> Prices do not include taxes. You pay any sales, use or similar tax that applies, other than tax on our income.</p>
        <p><strong>Failed payments.</strong> If a payment fails, you have {GRACE_DAYS} days to fix it. After that, your workspace becomes read-only until payment is received.</p>
        <p><strong>Price changes.</strong> We will email your firm&rsquo;s owners at least {NOTICE_DAYS} days before a price increase applies to you. You can cancel before it takes effect.</p>
      </>
    ),
  },
  {
    id: "refunds",
    title: "Cancellation and refunds",
    body: (
      <>
        <p>You can cancel at any time in Settings, under Manage billing. You keep access until the end of the month you have paid for, and you are not charged again.</p>
        <p>We do not refund partial months, except where these terms say so or the law requires it.</p>
        <p>If you were charged by mistake, write to {mail(SUPPORT_EMAIL)} within {REFUND_DAYS} days of the charge and we will refund it.</p>
      </>
    ),
  },
  {
    id: "data-protection",
    title: "Security and personal data",
    body: (
      <>
        <p>We protect Whitlock with the measures described on our <Link href="/trust">security page</Link>. No online service is completely secure, but we will tell your firm without undue delay, and within 72 hours, after we learn of a breach of personal data that affects your content.</p>
        <p>Our <Link href="/privacy">privacy policy</Link> explains how we handle personal data. If your firm needs a data processing agreement, download it from the security page and send it to {mail(SUPPORT_EMAIL)}. Once signed, it becomes part of these terms.</p>
      </>
    ),
  },
  {
    id: "our-rights",
    title: "Our rights in Whitlock",
    body: (
      <>
        <p>We own Whitlock, including its software, design and name. While your firm has a trial or a paid plan, we give its members a limited right to use Whitlock for the firm&rsquo;s own work. The right cannot be transferred, except as these terms allow.</p>
        <p>If you send us suggestions, we may use them freely. This does not give us any right to your content.</p>
        <p>We will not use your firm&rsquo;s name or logo in marketing without your permission.</p>
      </>
    ),
  },
  {
    id: "ending",
    title: "Suspension and ending the service",
    body: (
      <>
        <p>You can stop using Whitlock at any time. An owner can close the firm&rsquo;s workspace in Settings.</p>
        <p>We may suspend an account if we reasonably need to stop a security risk, a legal violation or serious harm to the service. We will limit the suspension to what is needed and tell you as soon as we can.</p>
        <p>Either of us may end this agreement if the other seriously breaches it and does not fix the problem within 30 days of written notice. We may also end it for any other reason with at least {NOTICE_DAYS} days&rsquo; notice by email.</p>
        <p>If we end it other than for your breach, or you end it because of ours, we will refund the fees you have paid for the time after it ends.</p>
        <h3>Your data at the end</h3>
        <p>Export your data before you close the workspace. After an owner closes it, there are {DELETE_DAYS} days to change your mind, and then we delete it. Backups expire within a further {BACKUP_DAYS} days. If we end the agreement, you will have at least {DELETE_DAYS} days to export your data, unless the law prevents it.</p>
        <p>Sections that by their nature should continue, such as confidentiality, fees owed, disclaimers and liability, remain in force.</p>
      </>
    ),
  },
  {
    id: "warranties",
    title: "Disclaimers",
    body: (
      <>
        <p>We will provide Whitlock with reasonable care and skill.</p>
        <p><strong>Apart from that, and to the extent the law allows, Whitlock and its output are provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. We give no other warranties, express or implied, including warranties of merchantability, fitness for a particular purpose, accuracy and non-infringement. We do not promise that Whitlock will be uninterrupted or free of errors, or that output will be correct.</strong></p>
      </>
    ),
  },
  {
    id: "liability",
    title: "Limits on liability",
    body: (
      <>
        <p><strong>To the extent the law allows, neither of us is liable to the other for lost profits, lost business, lost goodwill, or indirect, special, consequential or punitive damages, even if told they were possible.</strong></p>
        <p><strong>To the extent the law allows, each party&rsquo;s total liability arising from these terms or Whitlock is limited to the fees your firm paid us in the 12 months before the event that caused the claim, or US $100 if that is greater.</strong></p>
        <p>These limits do not apply to fees you owe, to your duties in the next section, to your misuse of our intellectual property, or to liability that the law does not allow us to limit, such as liability for fraud.</p>
      </>
    ),
  },
  {
    id: "claims",
    title: "Claims by other people",
    body: (
      <p>If someone else brings a claim against us because of your content, your use of Whitlock in breach of these terms, or your professional services, you will cover the resulting damages, settlements and reasonable legal costs, except to the extent that we caused the claim. We will tell you promptly, let you lead the defense, and give reasonable help. You may not settle in a way that admits fault for us, or places a duty on us, without our consent.</p>
    ),
  },
  {
    id: "law",
    title: "Governing law and disputes",
    body: (
      <>
        <p>The laws of the State of Delaware, United States, govern these terms, without regard to its rules on conflicts of law. The state and federal courts in Delaware have exclusive jurisdiction, although either of us may ask any competent court for an urgent order to protect confidential information or intellectual property.</p>
        <p>Before starting a case, contact us at {mail(SUPPORT_EMAIL)}. We will both try in good faith to settle the matter for at least 30 days.</p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to Whitlock and these terms",
    body: (
      <>
        <p>We improve Whitlock regularly, and may add, change or remove features. If we remove something your firm materially depends on, you may cancel and we will refund the fees you have paid for the remaining time.</p>
        <p>We may update these terms. For a material change, we will email your firm&rsquo;s owners at least {NOTICE_DAYS} days before it applies, unless the law requires it sooner. If you do not agree, you can cancel before that date. Using Whitlock after it means that you accept the change.</p>
      </>
    ),
  },
  {
    id: "general",
    title: "General",
    body: (
      <ul>
        <li><strong>Notices.</strong> We send notices to the email addresses of your firm&rsquo;s owners. Send notices to us at {mail(SUPPORT_EMAIL)}.</li>
        <li><strong>Transfer.</strong> Neither of us may transfer this agreement without the other&rsquo;s consent, except to a company that takes over the business it relates to.</li>
        <li><strong>Events outside our control.</strong> Neither of us is responsible for a delay caused by events beyond our reasonable control. This does not excuse payment.</li>
        <li><strong>Entire agreement.</strong> These terms, and any data processing agreement or other document we have both signed, are the whole agreement between us about Whitlock.</li>
        <li><strong>If a part is invalid.</strong> The rest remains in force. Not enforcing a term is not a waiver of it.</li>
        <li><strong>Relationship.</strong> We are independent businesses. No one else has rights under these terms.</li>
      </ul>
    ),
  },
  {
    id: "contact",
    title: "Contact",
    body: <p>{COMPANY}, {COMPANY_ADDRESS}. Email {mail(SUPPORT_EMAIL)}.</p>,
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      updated={LEGAL_UPDATED}
      intro={<p>These terms explain what you can expect from Whitlock, and what we expect from your firm. Please read them before you use the service.</p>}
      summary={[
        "Your content belongs to your firm. It is confidential, and it is not used to train AI models.",
        "AI can be wrong. A qualified person must review its work, and Whitlock does not give legal advice.",
        "Paid plans renew each month until you cancel. You can cancel at any time.",
        "Medical records may not be uploaded until a HIPAA agreement is in place.",
        "Our liability is limited.",
      ]}
      sections={SECTIONS}
    />
  );
}
