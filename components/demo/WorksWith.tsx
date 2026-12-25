import type { StaticImageData } from "next/image";
import excel from "./logos/excel.svg";
import google from "./logos/google.svg";
import microsoft from "./logos/microsoft.svg";
import outlook from "./logos/outlook.svg";
import pdf from "./logos/pdf.svg";
import powerpoint from "./logos/powerpoint.svg";
import word from "./logos/word.svg";
import "./demo.css";

/** Only what Whitlock really works with. Add a logo here when the feature behind it is on for every firm. */
const TOOLS: { name: string; text: string; logos: StaticImageData[] }[] = [
  { name: "Word", text: "Review and edit contracts", logos: [word] },
  { name: "Outlook", text: "Save email to the matter", logos: [outlook] },
  { name: "PDF", text: "Read files and open the cited page", logos: [pdf] },
  { name: "Excel", text: "Read files and export tables", logos: [excel] },
  { name: "PowerPoint", text: "Read presentations", logos: [powerpoint] },
  { name: "Google, Microsoft", text: "Sign in with a work account", logos: [google, microsoft] },
];

/** The programs a firm already has, with their logos. */
export const WorksWith = () => (
  <section className="h-wrap ad-with">
    <h2>Works with the software your firm uses</h2>
    <ul>
      {TOOLS.map((t) => (
        <li key={t.name}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing */}
          <div>{t.logos.map((l) => <img key={l.src} src={l.src} width={48} height={48} alt="" loading="lazy" />)}</div>
          <b>{t.name}</b>
          <span>{t.text}</span>
        </li>
      ))}
    </ul>
  </section>
);
