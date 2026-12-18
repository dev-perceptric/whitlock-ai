import Link from "next/link";

export default function NotFound() {
  return (
    <main className="auth">
      <div className="auth-box" style={{ textAlign: "center" }}>
        <h1 style={{ marginBottom: 8 }}>Not found</h1>
        <p className="muted">This page does not exist, or you do not have access to it.</p>
        <Link href="/" className="btn secondary" style={{ marginTop: 12 }}>
          Go home
        </Link>
      </div>
    </main>
  );
}
