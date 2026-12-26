import { FileDown } from "lucide-react";
import type { Metadata } from "next";
import { Drawing } from "@/components/Drawing";
import { Closing } from "@/components/home/Closing";
import { PublicShell } from "@/components/PublicShell";
import { SECURITY_EMAIL } from "@/lib/company";
import { SECURITY_POINTS, SUBPROCESSORS } from "@/lib/trust";

export const metadata: Metadata = {
  title: "Security · Whitlock",
  description: "How Whitlock protects client information, including access controls, ethical walls, audit logs, data retention, subprocessors and documentation.",
};

export default function TrustPage() {
  return (
    <PublicShell last={<Closing title="Try Whitlock at your firm" />}>
      <article data-testid="trust">
        <header className="s-head">
          <h1>Security and data protection</h1>
          <p>Your clients trust you with confidential information, and Whitlock is designed to protect it. Review our security measures and download the documentation your firm requires.</p>
          <div>
            <a className="h-btn" href="/trust/dpa.docx" download data-testid="trust-dpa"><FileDown size={18} aria-hidden /> Data processing agreement</a>
            <a className="h-btn plain" href="/trust/questionnaire.csv" download data-testid="trust-questionnaire"><FileDown size={18} aria-hidden /> Security questionnaire</a>
          </div>
        </header>

        <section>
          <h2>Security measures</h2>
          <dl className="s-facts">
            {SECURITY_POINTS.map((p) => <div key={p.title}><dt><Drawing figure={p.figure} flush />{p.title}</dt><dd>{p.text}</dd></div>)}
          </dl>
        </section>

        <section>
          <h2>Subprocessors</h2>
          <p className="h-sub">These companies process data on behalf of Whitlock. We provide 30 days&rsquo; notice before adding another.</p>
          <table className="s-table" data-testid="subprocessors">
            <thead>
              <tr><th scope="col">Company</th><th scope="col">Purpose</th><th scope="col">Data</th><th scope="col">Location</th></tr>
            </thead>
            <tbody>
              {SUBPROCESSORS.map((s) => (
                <tr key={s.name}>
                  <th scope="row">{s.name}</th>
                  <td data-label="Purpose">{s.purpose}</td>
                  <td data-label="Data">{s.data}</td>
                  <td data-label="Location">{s.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section>
          <h2>Report a security issue</h2>
          <p className="h-sub">
            Contact <a href={`mailto:${SECURITY_EMAIL}`}>{SECURITY_EMAIL}</a>. We respond within two business days. Our{" "}
            <a href="/.well-known/security.txt">security.txt</a> file contains further details.
          </p>
        </section>
      </article>
    </PublicShell>
  );
}
