import type { StaticImageData } from "next/image";
import { Photo } from "./Photo";
import administrator from "./photos/administrator.webp";
import associate from "./photos/associate.webp";
import paralegal from "./photos/paralegal.webp";
import partner from "./photos/partner.webp";

type Role = { name: string; text: string; link: string; to: string; photo: StaticImageData; alt: string };

const ROLES: Role[] = [
  { name: "Partners", text: "Read a summary before the call, then open the page behind any line you want to check yourself.", link: "See a deposition summary", to: "#depositions", photo: partner, alt: "A smiling man in a blue suit and orange tie" },
  { name: "Associates", text: "Get a first pass on a contract in Word, and spend your time on the terms that need judgment.", link: "See a contract review", to: "#word", photo: associate, alt: "A woman in a teal blazer smiling at someone off camera" },
  { name: "Paralegals", text: "Sort records and bills into a timeline, and see which ones you still need to ask for.", link: "See an injury case", to: "#injury", photo: paralegal, alt: "A woman with glasses and a cream jacket in front of a whiteboard" },
  { name: "Firm administrators", text: "Choose who can open each matter, and look back at who downloaded, shared or deleted a file.", link: "See how files are protected", to: "#safety", photo: administrator, alt: "A smiling woman in a navy sweater leaning on a brick wall" },
];

/** Who uses Whitlock at a firm, and where to see their part of it. */
export function People() {
  return (
    <section className="h-wrap h-people">
      <h2>Something useful for everyone at the firm</h2>
      <ul>
        {ROLES.map((r) => (
          <li key={r.name}>
            <Photo src={r.photo} alt={r.alt} />
            <h3>{r.name}</h3>
            <p>{r.text}</p>
            <a href={r.to}>{r.link}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
