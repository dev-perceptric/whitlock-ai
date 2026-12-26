import type { Metadata } from "next";
import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { PublicShell } from "@/components/PublicShell";
import { COMPANY, COMPANY_ADDRESS, PRIVACY_EMAIL, SECURITY_EMAIL, SUPPORT_EMAIL } from "@/lib/company";
import type { FigureName } from "@/lib/hairline/figures";

export const metadata: Metadata = {
  title: "Contact · Whitlock",
  description: "Contact Whitlock about your account, billing and refunds, personal data or a security issue.",
};

const REASONS: { title: string; text: string; email: string; figure: FigureName }[] = [
  { title: "Support", figure: "mailbox", text: "Questions about your account or how Whitlock works.", email: SUPPORT_EMAIL },
  { title: "Billing and refunds", figure: "coins", text: "Questions about a plan, an invoice or a charge.", email: SUPPORT_EMAIL },
  { title: "Privacy", figure: "folder", text: "Requests to access, correct or delete personal data.", email: PRIVACY_EMAIL },
  { title: "Security", figure: "shield", text: "Reports of a security issue in Whitlock.", email: SECURITY_EMAIL },
];

export default function ContactPage() {
  return (
    <PublicShell>
      <header className="s-head">
        <h1>Contact Whitlock</h1>
        <p>Write to us by email. Please do not include confidential client information in your message.</p>
      </header>
      <dl className="s-facts">
        {REASONS.map((r) => (
          <div key={r.title}>
            <dt><Drawing figure={r.figure} flush />{r.title}</dt>
            <dd>{r.text}</dd>
            <dd><a href={`mailto:${r.email}`}>{r.email}</a></dd>
          </div>
        ))}
      </dl>
      <section>
        <h2>Company details</h2>
        <p className="h-sub">Whitlock is a product of {COMPANY}, {COMPANY_ADDRESS}. Our <Link href="/terms#refunds">cancellation and refund policy</Link> is part of the terms of service.</p>
      </section>
    </PublicShell>
  );
}
