import { PublicShell } from "@/components/PublicShell";
import { SECURITY_POINTS, SUBPROCESSORS } from "@/lib/trust";

export const metadata = { title: "Trust and security · Whitlock" };

export default function TrustPage() {
  return (
    <PublicShell>
      <article className="prose-page" data-testid="trust">
        <h1 className="public-title">Trust and security</h1>
        <p className="lede">How Whitlock keeps your firm&apos;s documents safe, and the paperwork your IT team will ask for.</p>

        <div className="trust-downloads">
          <a className="btn" href="/trust/dpa.docx" download data-testid="trust-dpa">
            Data processing agreement (.docx)
          </a>
          <a className="btn secondary" href="/trust/questionnaire.csv" download data-testid="trust-questionnaire">
            Security questionnaire (.csv)
          </a>
        </div>

        <h2>How we protect your data</h2>
        <div className="trust-grid">
          {SECURITY_POINTS.map((p) => (
            <div className="trust-point" key={p.title}>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </div>
          ))}
        </div>

        <h2>Subprocessors</h2>
        <p>Companies that process data for Whitlock. We give 30 days&apos; notice before adding one.</p>
        <table className="dtable" data-testid="subprocessors">
          <thead>
            <tr>
              <th>Company</th>
              <th>What for</th>
              <th>Data</th>
              <th>Where</th>
            </tr>
          </thead>
          <tbody>
            {SUBPROCESSORS.map((s) => (
              <tr key={s.name}>
                <td>{s.name}</td>
                <td>{s.purpose}</td>
                <td className="dim">{s.data}</td>
                <td className="dim">{s.location}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2>Report a security problem</h2>
        <p>
          Email <a href="mailto:security@askwhitlock.com">security@askwhitlock.com</a>. We answer within 2 business days. See also{" "}
          <a href="/.well-known/security.txt">security.txt</a>.
        </p>
      </article>
    </PublicShell>
  );
}
