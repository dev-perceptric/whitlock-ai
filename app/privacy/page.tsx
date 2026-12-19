import { PublicShell } from "@/components/PublicShell";

export const metadata = { title: "Privacy · Whitlock" };

export default function PrivacyPage() {
  return (
    <PublicShell>
      <article className="prose-page">
        <h1 className="public-title">Privacy policy</h1>
        <p className="muted">Last updated: December 2026</p>
        <h2>What we collect</h2>
        <ul>
          <li>Account details: name, work email, firm name, and how you sign in.</li>
          <li>Content you add: files, questions, drafts, review tables and workflows.</li>
          <li>Usage records: sign-ins, device and IP address, AI use, and the firm&apos;s audit log.</li>
          <li>Billing details, handled by Stripe. We never see full card numbers.</li>
        </ul>
        <h2>How we use it</h2>
        <p>To run Whitlock for your firm, keep it secure, bill for it, and support you. We do not sell personal data and we do not use your content to train AI models.</p>
        <h2>Who processes it</h2>
        <ul>
          <li>Our cloud host and file storage provider, in the region we tell you at signup.</li>
          <li>Anthropic, to run AI requests. Content is not used for training.</li>
          <li>Stripe for payments and Resend for email.</li>
          <li>Google or Microsoft only when you choose to connect them or sign in with them.</li>
        </ul>
        <h2>Who can see your firm&apos;s data</h2>
        <p>Members of your firm, limited by Vault sharing and ethical walls, and guests you invite to a Space, who see only what is shared there. Whitlock staff access data only to fix a problem you report or when the law requires it, and that access is logged.</p>
        <h2>How long we keep it</h2>
        <p>While your firm is active, and as set by your firm&apos;s retention rules. When a firm is closed, its data is deleted within 30 days and backups expire on their normal schedule.</p>
        <h2>Your rights</h2>
        <p>Your firm&apos;s admins can export or delete the firm&apos;s data. You can ask us to access, correct or delete your personal data by writing to privacy@askwhitlock.com.</p>
      </article>
    </PublicShell>
  );
}
