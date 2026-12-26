import type { ReactNode } from "react";
import { HOME_CLASS } from "./home/fonts";
import "./home/home.css";
import "./home/front.css";
import { SiteFoot } from "./home/SiteFoot";
import { SiteHead } from "./home/SiteHead";
import "./platform/process.css";
import "./public.css";

/** The page around pricing, contact, security, terms and privacy. `last` goes below the main part, at full width. */
export function PublicShell({ children, last }: { children: ReactNode; last?: ReactNode }) {
  return (
    <div className={HOME_CLASS}>
      <SiteHead />
      <main>
        <div className="h-wrap s-main">{children}</div>
        {last}
      </main>
      <SiteFoot />
    </div>
  );
}
