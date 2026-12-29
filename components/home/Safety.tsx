import { ArrowRight, ArrowUpRight, Lock } from "lucide-react";
import Link from "next/link";
import { Eyebrow } from "./Eyebrow";

const PARTS: { name: string; points: { title: string; text: string }[] }[] = [
  {
    name: "Confidentiality",
    points: [
      { title: "No training on your content.", text: "Your files and questions are not used to train AI models." },
      { title: "Separate firm data.", text: "Each firm’s data is kept separate. Automated tests confirm it on every change to Whitlock." },
    ],
  },
  {
    name: "Access",
    points: [
      { title: "Ethical walls.", text: "Close a matter to anyone in the firm, including administrators." },
      { title: "Firm sign-in.", text: "Google and Microsoft on every plan, and SAML single sign-on on Firm." },
    ],
  },
  { name: "Records", points: [{ title: "Audit logs.", text: "Sign-ins, shares and downloads are recorded, and the record is kept for at least seven years." }] },
  { name: "Your data", points: [{ title: "Export and deletion.", text: "Export your data at any time. It is deleted 30 days after a firm closes." }] },
];

/** How client information is kept safe, in numbered rows. */
export function Safety() {
  return (
    <section className="h-wrap f-safe" id="safety">
      <div className="f-two">
        <div>
          <Eyebrow icon={Lock}>Security</Eyebrow>
          <h2>Security for client information.</h2>
          <Link href="/trust" className="h-btn plain small">Review our security measures<ArrowUpRight size={14} aria-hidden /></Link>
        </div>
        <p>Confidentiality is a professional duty. Whitlock is designed to help your firm keep it, from the way files are stored to the record of who opened them.</p>
      </div>
      <ol>
        {PARTS.map((part, i) => (
          <li key={part.name}>
            <div>
              <h3><span>0{i + 1}/</span> {part.name}</h3>
              <Link href="/trust">Learn more<span className="f-hidden"> about {part.name.toLowerCase()}</span><ArrowRight size={14} aria-hidden /></Link>
            </div>
            <dl>{part.points.map((p) => <div key={p.title}><dt>{p.title}</dt><dd>{p.text}</dd></div>)}</dl>
          </li>
        ))}
      </ol>
    </section>
  );
}
