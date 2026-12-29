import type { StaticImageData } from "next/image";
import excel from "@/components/demo/logos/excel.svg";
import google from "@/components/demo/logos/google.svg";
import microsoft from "@/components/demo/logos/microsoft.svg";
import outlook from "@/components/demo/logos/outlook.svg";
import pdf from "@/components/demo/logos/pdf.svg";
import powerpoint from "@/components/demo/logos/powerpoint.svg";
import word from "@/components/demo/logos/word.svg";

const TOOLS: [string, StaticImageData][] = [["Word", word], ["Outlook", outlook], ["PDF", pdf], ["Excel", excel], ["PowerPoint", powerpoint], ["Google", google], ["Microsoft", microsoft]];

/** One thin row of the programs Whitlock works with. */
export const Tools = () => (
  <section className="h-wrap f-tools" aria-label="Works with">
    <div>
      <b>Works with</b>
      <ul>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing */}
        {TOOLS.map(([name, logo]) => <li key={name}><img src={logo.src} width={22} height={22} alt="" loading="lazy" />{name}</li>)}
      </ul>
    </div>
  </section>
);
