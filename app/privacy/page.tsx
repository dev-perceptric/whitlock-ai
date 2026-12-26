import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, type LegalSection } from "@/components/LegalPage";
import { BACKUP_DAYS, COMPANY, COMPANY_ADDRESS, DELETE_DAYS, LEGAL_UPDATED, NOTICE_DAYS, PRIVACY_EMAIL, SECURITY_EMAIL } from "@/lib/company";

export const metadata: Metadata = {
  title: "Privacy policy · Whitlock",
  description: "What personal data Whitlock collects, why, who processes it, how long it is kept, and how to access, correct or delete it.",
};

const mail = (to: string) => <a href={`mailto:${to}`}>{to}</a>;

const SECTIONS: LegalSection[] = [
  {
    id: "who",
    title: "Who is responsible for your data",
    body: (
      <>
        <p>Whitlock is provided by {COMPANY}, {COMPANY_ADDRESS} (&ldquo;Whitlock&rdquo;, &ldquo;we&rdquo;). Our role depends on the data:</p>
        <ul>
          <li><strong>Account, billing, security and website data.</strong> We decide how it is used, and this policy applies.</li>
          <li><strong>Content that a firm puts into Whitlock.</strong> The firm decides how it is used, and we process it on the firm&rsquo;s instructions. If you are a client, a guest or a person named in a firm&rsquo;s files, please contact that firm first. We will help it respond to you.</li>
        </ul>
      </>
    ),
  },
  {
    id: "collect",
    title: "What we collect",
    body: (
      <>
        <h3>From you and your firm</h3>
        <ul>
          <li><strong>Account details:</strong> your name, work email, firm, role and settings. If you use a password, we store it only in hashed form.</li>
          <li><strong>Firm content:</strong> files, emails, questions, instructions, drafts, review tables, workflows, and anything guests add to a Space. It can include personal data about clients and other people.</li>
          <li><strong>Billing details:</strong> plan, invoices, billing name, address and tax ID. Stripe collects card details. We never see full card numbers.</li>
          <li><strong>Messages</strong> you send us.</li>
        </ul>
        <h3>When you use Whitlock</h3>
        <ul>
          <li><strong>Security and technical records:</strong> IP address, browser and device type, sign-in times and error reports.</li>
          <li><strong>Activity records:</strong> the firm&rsquo;s audit log and amounts of AI use. The firm&rsquo;s administrators can see these.</li>
        </ul>
        <h3>From other services</h3>
        <ul>
          <li><strong>Sign-in providers:</strong> your name and email, when you sign in with Google, Microsoft or your firm&rsquo;s single sign-on.</li>
          <li><strong>Services you connect:</strong> the files, pages and messages described in described in &ldquo;Google, Microsoft and other connected services&rdquo; belowldquo;Services you connectdescribed in &ldquo;Google, Microsoft and other connected services&rdquo; belowrdquo; below.</li>
        </ul>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use it",
    body: (
      <>
        <ul>
          <li>to provide Whitlock, including searching, reading and drafting with AI</li>
          <li>to create accounts, sign people in and control access</li>
          <li>to bill for the service</li>
          <li>to answer questions and fix problems</li>
          <li>to protect Whitlock and its users against misuse</li>
          <li>to send service messages, such as invitations, reminders and trial notices</li>
          <li>to understand, from counts such as sign-ups and features used, how Whitlock is used</li>
          <li>to meet our legal duties and protect legal rights</li>
        </ul>
        <p><strong>We do not sell personal data, use it for advertising, or share it for cross-site advertising. We do not use firm content to train AI models, and we do not allow the companies that process it for us to do so.</strong></p>
        <p>We do not use automated decisions that have a legal or similarly significant effect on you.</p>
      </>
    ),
  },
  {
    id: "legal-bases",
    title: "Legal bases in Europe and the UK",
    body: (
      <>
        <p>Where European or UK data protection law applies to data we are responsible for, we rely on:</p>
        <ul>
          <li><strong>Contract:</strong> to provide the service you or your firm asked for</li>
          <li><strong>Legitimate interests:</strong> to keep Whitlock secure, support users, and improve and run our business, in ways that do not override your rights</li>
          <li><strong>Legal duty:</strong> to keep tax and accounting records and answer lawful requests</li>
          <li><strong>Consent:</strong> where we ask for it. You can withdraw it at any time.</li>
        </ul>
      </>
    ),
  },
  {
    id: "ai",
    title: "How AI requests work",
    body: (
      <>
        <p>When someone uses an AI feature, Whitlock sends the AI provider what the request needs: the question or instruction, earlier turns of the conversation, and relevant passages or pages from the files that person can access.</p>
        <p>Our AI provider is Anthropic. Its <a href="https://www.anthropic.com/legal/commercial-terms" target="_blank" rel="noopener noreferrer">commercial terms</a> do not allow it to train models on this content. Anthropic may keep content for a limited time under its own terms, for example to detect misuse. A firm that uses its own Anthropic key has its own agreement with Anthropic, which decides how long content is kept.</p>
        <p>When a request searches the web or a public legal source, such as CourtListener, SEC filings or official law databases, the search words are sent to that source. We do not send it your files. Administrators can turn off outside sources in Settings.</p>
      </>
    ),
  },
  {
    id: "connected",
    title: "Services you connect",
    body: (
      <>
        <p>These connections are optional. Whitlock uses what it receives only for the features described here.</p>
        <ul>
          <li><strong>Google Drive:</strong> Whitlock reads only the files you choose, and checks them for new versions.</li>
          <li><strong>Microsoft OneDrive and SharePoint:</strong> Whitlock imports the files you choose, and checks them for new versions.</li>
          <li><strong>Microsoft 365 email:</strong> if you connect Microsoft 365, Whitlock can read your new email once a day to find messages that need action and suggest the matter and deadline. It uses the sender, subject, date and a preview of the text, and keeps an entry only for messages that need action. It cannot send, change or delete email.</li>
          <li><strong>Outlook and Word add-ins:</strong> they read the email or document you have open when you use them.</li>
          <li><strong>iManage and NetDocuments:</strong> Whitlock exchanges the files and workspaces you choose.</li>
          <li><strong>Box, Dropbox, Notion, Confluence and Slack:</strong> Whitlock imports the files you choose, or searches your pages and messages to answer your questions. Nango provides these connections.</li>
        </ul>
        <p>You can disconnect a service in Settings. We then delete its sign-in tokens. Files you have already imported stay in your firm&rsquo;s workspace until they are deleted there.</p>
        <p>Whitlock&rsquo;s use and transfer of information received from Google APIs to any other app will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
      </>
    ),
  },
  {
    id: "share",
    title: "Who receives it",
    body: (
      <>
        <ul>
          <li><strong>Your firm.</strong> Members see what their role, Vault sharing and ethical walls allow. Administrators manage accounts and can see the audit log. Guests see only what is shared in their Space.</li>
          <li><strong>Companies that help us run Whitlock,</strong> for hosting, file storage, AI, search, payments, email and error reports. They may use the data only to provide their service. The <Link href="/trust">security page</Link> lists each one, what it does and what it receives.</li>
          <li><strong>Services you connect,</strong> at your direction.</li>
          <li><strong>Authorities and courts,</strong> when the law requires it. If the request is for firm content, we tell the firm first, unless the law forbids it.</li>
          <li><strong>Advisers,</strong> such as lawyers and accountants, who must keep the data confidential.</li>
          <li><strong>A new owner,</strong> if our business is sold or merged. This policy continues to apply until you are told of a change.</li>
        </ul>
        <p>Our staff look at firm content only to solve a problem the firm has reported, to protect the service, or when the law requires it. We keep a record of that access.</p>
      </>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: (
      <>
        <ul>
          <li><strong>Firm content and the audit log:</strong> while the firm&rsquo;s workspace is open. Members can delete items, and administrators can set rules that delete a closed matter&rsquo;s work after a period they choose. A legal hold stops deletion.</li>
          <li><strong>After a firm closes its workspace:</strong> we delete its content, and the accounts of members who belong to no other firm, after {DELETE_DAYS} days.</li>
          <li><strong>Backups:</strong> up to {BACKUP_DAYS} further days.</li>
          <li><strong>Failed sign-in records:</strong> about one day.</li>
          <li><strong>Invoices and tax records:</strong> as long as the law requires.</li>
          <li><strong>Messages you send us:</strong> as long as needed to help you and keep a record of it.</li>
        </ul>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <>
        <p>We use only the cookies Whitlock needs to work. They keep you or a guest signed in, for up to 30 days, and protect the sign-in and connection steps for a few minutes. Whitlock also saves a few items in your browser, such as whether the sidebar is open, details you ask it to fill in again, and the sign-in for the Office add-ins.</p>
        <p>We do not use advertising or analytics cookies, so there is nothing to opt out of. Blocking the cookies we do use will stop you from signing in.</p>
      </>
    ),
  },
  {
    id: "security",
    title: "Security",
    body: (
      <p>We use encrypted connections, keep each firm&rsquo;s data separate, limit who can reach our systems, and test every change. The <Link href="/trust">security page</Link> describes our measures. No system is completely secure. If a breach affects your personal data, we will notify the affected firms and people as the law requires. Report a concern to {mail(SECURITY_EMAIL)}.</p>
    ),
  },
  {
    id: "transfers",
    title: "Where data is processed",
    body: (
      <p>We and the companies that help us operate in the United States and other countries, so your data may be processed outside your own. Their privacy laws may differ from yours. Where the law requires a safeguard for a transfer, we use one, such as the European Commission&rsquo;s standard contractual clauses and the UK addendum. Write to {mail(PRIVACY_EMAIL)} for more information.</p>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>Depending on where you live, you may have the right to:</p>
        <ul>
          <li>know what personal data we hold about you, and receive a copy</li>
          <li>correct or delete it</li>
          <li>object to how we use it, or ask us to limit that use</li>
          <li>receive it in a form you can move elsewhere</li>
          <li>complain to your data protection authority</li>
        </ul>
        <p>Write to {mail(PRIVACY_EMAIL)}. We answer within 30 days, or tell you if we need longer and the law allows it. We may ask for information to confirm who you are. Someone else may ask for you if you have authorized them. If we refuse, you may reply and ask us to review the decision. We will not treat you differently for using your rights.</p>
        <p>If your request is about firm content, we will pass it to the firm. Firms can also export and delete their content in Settings.</p>
        <p>We do not sell or share personal data as those terms are defined in California law, and we have no plans to.</p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: <p>Whitlock is for professionals. It is not meant for anyone under 18, and we do not knowingly open accounts for them. A firm&rsquo;s files may mention children, and the firm is responsible for that content.</p>,
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: <p>We will update the date at the top when this policy changes. For a material change, we will email firm owners at least {NOTICE_DAYS} days before it applies, unless the law requires it sooner.</p>,
  },
  {
    id: "contact",
    title: "Contact",
    body: <p>{COMPANY}, {COMPANY_ADDRESS}. Email {mail(PRIVACY_EMAIL)}.</p>,
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated={LEGAL_UPDATED}
      intro={<p>Law firms trust Whitlock with confidential information. This policy explains what personal data we collect, why we need it, who processes it and the choices you have.</p>}
      summary={[
        "We use personal data to provide, secure and bill for Whitlock.",
        "We do not sell it, use it for advertising or use firm content to train AI models.",
        "Each firm controls its own content, and can export or delete it.",
        "We use no advertising or analytics cookies.",
      ]}
      sections={SECTIONS}
    />
  );
}
