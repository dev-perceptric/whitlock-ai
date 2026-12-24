import Link from "next/link";
import { onApp, onSite } from "@/lib/site";

/** Header and footer for public pages: pricing, terms, privacy. */
export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public">
      <header className="public-head">
        <a href={onSite("/")} className="brand">
          Whitlock
        </a>
        <nav>
          <a href={onSite("/platform")}>Platform</a>
          <Link href="/pricing">Pricing</Link>
          <a href={onApp("/login")}>Sign in</a>
          <a href={onApp("/signup")} className="btn sm">
            Start free trial
          </a>
        </nav>
      </header>
      <main className="public-main">{children}</main>
      <footer className="public-foot">
        <span>© Whitlock</span>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/trust">Security</Link>
      </footer>
    </div>
  );
}
