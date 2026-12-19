import { PublicShell } from "@/components/PublicShell";

export const metadata = { title: "Terms · Whitlock" };

export default function TermsPage() {
  return (
    <PublicShell>
      <article className="prose-page">
        <h1 className="public-title">Terms of service</h1>
        <p className="muted">Last updated: December 2026</p>
        <h2>The service</h2>
        <p>Whitlock is software that helps legal teams search, review and draft from their own documents with AI. These terms are between Whitlock and the firm that signs up (&quot;you&quot;).</p>
        <h2>Your account</h2>
        <p>You are responsible for who you invite and for keeping sign-in details safe. Admins can remove members at any time. Tell us at once if you think your account was misused.</p>
        <h2>Your content</h2>
        <p>You own the files, questions and drafts you put into Whitlock. We use them only to run the service for you. We do not use your content to train AI models. Our AI provider processes content under terms that also forbid training on it.</p>
        <h2>AI output</h2>
        <p>Answers and drafts can be wrong or incomplete. They are a starting point for a qualified person to check. Whitlock does not give legal advice.</p>
        <h2>Acceptable use</h2>
        <p>Do not use Whitlock to break the law, to upload content you have no right to use, to probe or overload the service, or to get around plan limits.</p>
        <h2>Trial, fees and renewal</h2>
        <p>New firms get a free trial. After it, paid plans are billed monthly per member through Stripe and renew until canceled. Seat changes are prorated. If a payment fails and is not fixed within the grace period, the firm becomes read-only until it is.</p>
        <h2>Ending the service</h2>
        <p>You can cancel any time from Manage billing. You can export your data before you close your firm. After a firm is closed we delete its data within 30 days, apart from backups that expire on their normal schedule.</p>
        <h2>Liability</h2>
        <p>The service is provided as is. To the extent the law allows, our total liability is limited to the fees you paid in the 12 months before the claim.</p>
        <h2>Changes</h2>
        <p>We will give at least 30 days&apos; notice of material changes to these terms by email to firm owners.</p>
      </article>
    </PublicShell>
  );
}
