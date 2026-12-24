import Link from "next/link";
import { platformPath } from "@/lib/platform";
import { AREAS_PATH } from "@/lib/practice-areas";
import { onApp } from "@/lib/site";
import { USES_PATH } from "@/lib/use-cases";
import { PlatformMenu } from "./PlatformMenu";

/** The header on the homepage and the Platform pages. On the homepage, links go to the part of the page that covers them. */
export function SiteHead({ home = false }: { home?: boolean }) {
  const links = home
    ? [["Practice areas", AREAS_PATH], ["Use cases", USES_PATH], ["Security", "#safety"], ["Workflows", "#jobs"], ["Pricing", "#price"]]
    : [["Practice areas", AREAS_PATH], ["Use cases", USES_PATH], ["Security", "/trust"], ["Workflows", platformPath("practice-workflows")], ["Pricing", "/pricing"]];
  return (
    <header className="h-head">
      <Link href="/" className="h-brand">Whitlock</Link>
      <nav aria-label="Main">
        <PlatformMenu login={onApp("/login")} />
        {links.map(([name, to]) => <a key={name} href={to} className="h-wide">{name}</a>)}
        <a href={onApp("/login")} className="h-signin">Sign in</a>
        <a href={onApp("/signup")} className="h-btn small">Start free trial</a>
      </nav>
    </header>
  );
}
