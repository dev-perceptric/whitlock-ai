import Link from "next/link";

/** Header and footer for public pages: pricing, terms, privacy. */
export function PublicShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="public">
      <header className="public-head">
        <Link href="/pricing" className="brand">
          Whitlock
        </Link>
        <nav>
          <Link href="/pricing">Pricing</Link>
          <Link href="/login">Sign in</Link>
          <Link href="/signup" className="btn sm">
            Start free trial
          </Link>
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
