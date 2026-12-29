import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { COMPANY, COMPANY_ADDRESS, SUPPORT_EMAIL } from "@/lib/company";
import { INDUSTRIES_PATH, INDUSTRY_ITEMS, industryPath } from "@/lib/industries";
import { PLATFORM_ITEMS, platformPath } from "@/lib/platform";
import { AREA_ITEMS, AREAS_PATH, areaPath } from "@/lib/practice-areas";
import { onApp, onSite } from "@/lib/site";
import { TEAM_ITEMS, teamPath } from "@/lib/teams";
import { casePath, USE_ITEMS, USES_PATH } from "@/lib/use-cases";

/** The footer on the homepage and the Platform pages. */
export function SiteFoot() {
  return (
    <footer className="h-foot">
      <div className="h-wrap">
        <Link href={onSite("/")} className="h-brand"><LogoMark />Whitlock</Link>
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
          <nav aria-label="Solutions">
            <b>Solutions</b>
            {TEAM_ITEMS.map((t) => <Link key={t.slug} href={teamPath(t.slug)}>{t.name}</Link>)}
            {INDUSTRY_ITEMS.map((i) => <Link key={i.slug} href={industryPath(i.slug)}>{i.name}</Link>)}
            <Link href={INDUSTRIES_PATH}>All industries</Link>
          </nav>
          <nav aria-label="More">
            <b>More</b>
            <Link href="/pricing">Pricing</Link>
            <Link href="/blog">Blog</Link>
            <Link href="/trust">Security</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <a href={onApp("/login")}>Sign in</a>
          </nav>
        </div>
        <p>Whitlock is a product of {COMPANY}, {COMPANY_ADDRESS}. Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
        <p>Whitlock is not a law firm and does not provide legal advice. All output should be reviewed by a qualified lawyer.</p>
      </div>
    </footer>
  );
}
