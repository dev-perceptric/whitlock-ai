import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div style={{ textAlign: "center", maxWidth: 420 }}>
        <h1 className="title" style={{ marginBottom: 8 }}>Not found</h1>
        <p className="muted">This page does not exist, or you do not have access to it.</p>
        <Link href="/" className="btn secondary" style={{ marginTop: 12 }}>
          Go home
        </Link>
      </div>
    </main>
  );
}
