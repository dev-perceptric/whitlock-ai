import Link from "next/link";
import { PLATFORM_ITEMS, platformPath } from "@/lib/platform";
import { AREA_ITEMS, AREAS_PATH, areaPath } from "@/lib/practice-areas";
import { onApp } from "@/lib/site";
import { casePath, USE_ITEMS, USES_PATH } from "@/lib/use-cases";

/** The footer on the homepage and the Platform pages. */
export function SiteFoot() {
  return (
    <footer className="h-foot">
      <div className="h-wrap">
        <Link href="/" className="h-brand">Whitlock</Link>
        <div className="h-foot-cols">
          <nav aria-label="Features">
            <Link href="/platform">Features</Link>
            {PLATFORM_ITEMS.map((i) => <Link key={i.slug} href={platformPath(i.slug)}>{i.name}</Link>)}
          </nav>
          <nav aria-label="Practice areas">
            <Link href={AREAS_PATH}>Practice areas</Link>
            {AREA_ITEMS.map((a) => <Link key={a.slug} href={areaPath(a.slug)}>{a.name}</Link>)}
          </nav>
          <nav aria-label="Use cases">
            <Link href={USES_PATH}>Use cases</Link>
            {USE_ITEMS.map((i) => <Link key={i.slug} href={casePath(i.slug)}>{i.name}</Link>)}
          </nav>
          <nav aria-label="More">
            <b>More</b>
            <Link href="/pricing">Pricing</Link>
            <Link href="/trust">Security</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <a href={onApp("/login")}>Sign in</a>
          </nav>
        </div>
        <p>
          The people in the photos are from two free photo libraries,{" "}
          <a href="https://burst.shopify.com" target="_blank" rel="noreferrer">Burst</a> and{" "}
          <a href="https://nappy.co" target="_blank" rel="noreferrer">Nappy</a>. They aren’t Whitlock customers.
        </p>
        <p>Whitlock is software, and it doesn&rsquo;t give legal advice. Please have a lawyer check its work.</p>
      </div>
    </footer>
  );
}
