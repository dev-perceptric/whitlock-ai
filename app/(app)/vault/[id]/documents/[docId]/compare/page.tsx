import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { isUuid, withOrg } from "@/lib/db";
import { vaultAccess } from "@/lib/access";
import { getVault } from "@/lib/vaults";
import { versionPages } from "@/lib/versions";
import { compareText } from "@/lib/compare";

export const metadata = { title: "Compare versions · Whitlock" };

// Very long files are cut so the comparison stays quick.
const MAX_COMPARE_CHARS = 200_000;
// Accepts: any run of spaces, tabs or newlines, as in "a  b". Rejects: letters, as in "ab".
// https://regex101.com/?regex=%5Cs%2B&flags=g&testString=a%20%20b
const WORDS_RE = /\s+/;

function words(text: string): number {
  return text.trim() ? text.trim().split(WORDS_RE).length : 0;
}

export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; docId: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { id, docId } = await params;
  const sp = await searchParams;
  const ctx = await requireOrgPage();
  const from = Number(sp.from);
  const to = Number(sp.to);
  if (!isUuid(docId) || !Number.isInteger(from) || !Number.isInteger(to)) notFound();
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault || !(await vaultAccess(db, ctx.user.id, id)).see) return null;
    const d = await db.query<{ filename: string }>("SELECT filename FROM documents WHERE id = $1 AND vault_id = $2", [docId, id]);
    if (!d.rows.length) return null;
    const [a, b] = await Promise.all([versionPages(db, docId, from), versionPages(db, docId, to)]);
    if (!a || !b) return null;
    return { vault, filename: d.rows[0].filename, a: a.join("\n\n"), b: b.join("\n\n") };
  });
  if (!data) notFound();
  const cut = data.a.length > MAX_COMPARE_CHARS || data.b.length > MAX_COMPARE_CHARS;
  const parts = compareText(data.a.slice(0, MAX_COMPARE_CHARS), data.b.slice(0, MAX_COMPARE_CHARS));
  const added = parts.filter((p) => p.kind === "added").reduce((n, p) => n + words(p.text), 0);
  const removed = parts.filter((p) => p.kind === "removed").reduce((n, p) => n + words(p.text), 0);
  const docUrl = `/vault/${data.vault.id}/documents/${docId}`;
  const render: Record<string, (text: string, key: number) => React.ReactNode> = {
    added: (text, key) => <ins key={key}>{text}</ins>,
    removed: (text, key) => <del key={key}>{text}</del>,
    same: (text, key) => <span key={key}>{text}</span>,
  };

  return (
    <div className="page" style={{ maxWidth: 980 }}>
      <div className="topbar">
        <div className="crumb">
          <Link href={`${docUrl}#versions`} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href={`/vault/${data.vault.id}`}>{data.vault.name}</Link>
          <ChevronRight size={14} />
          <Link href={docUrl}>{data.filename}</Link>
          <ChevronRight size={14} />
          <span className="here">
            v{from} to v{to}
          </span>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">
          Changes from v{from} to v{to}
        </h1>
      </div>
      <div className="diff-stats">
        <span className="add">+{added.toLocaleString("en-US")} words added</span>
        <span className="rem">−{removed.toLocaleString("en-US")} words removed</span>
        {cut && <span>Only the first {MAX_COMPARE_CHARS.toLocaleString("en-US")} characters are compared.</span>}
      </div>
      <div className="card">
        {added + removed === 0 && <p className="muted">These versions have the same text.</p>}
        <div className="redline-text" data-testid="redline">
          {parts.map((p, i) => render[p.kind](p.text, i))}
        </div>
      </div>
    </div>
  );
}
