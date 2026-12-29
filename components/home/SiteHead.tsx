import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { onApp, onSite } from "@/lib/site";
import { SiteMenu } from "./SiteMenu";

/** The header on the homepage and the pages under it. On the homepage, links go to the part of the page that covers them. */
export function SiteHead({ home = false }: { home?: boolean }) {
  const links = [{ name: "Security", href: home ? "#safety" : "/trust" }, { name: "Pricing", href: home ? "#price" : "/pricing" }];
  return (
    <header className="h-head">
      <Link href={onSite("/")} className="h-brand"><LogoMark />Whitlock</Link>
      <nav aria-label="Main">
        <SiteMenu links={links} login={onApp("/login")} />
        {links.map((l) => <a key={l.name} href={l.href} className="h-wide">{l.name}</a>)}
        <a href={onApp("/login")} className="h-signin">Sign in</a>
        <a href={onApp("/signup")} className="h-btn small">Start free trial</a>
      </nav>
    </header>
  );
}
