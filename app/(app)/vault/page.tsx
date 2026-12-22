import { visibleVaultSql } from "@/lib/access";
import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { Drawing } from "@/components/Drawing";
import { EmptyState } from "@/components/EmptyState";
import { NewVault } from "@/components/NewVault";

export const metadata = { title: "Vaults · Whitlock" };

function size(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default async function VaultsPage() {
  const ctx = await requireOrgPage();
  const vaults = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; name: string; description: string; created_at: Date; docs: number; bytes: string; types: string[]; visibility: string; sample: boolean }>(
        `SELECT v.id, v.name, v.description, v.created_at, v.visibility, v.sample, count(d.id)::int AS docs,
                COALESCE(sum(d.size_bytes), 0) AS bytes,
                COALESCE(array_agg(DISTINCT d.doc_type) FILTER (WHERE d.doc_type <> '' AND d.doc_type <> 'Other'), '{}') AS types
           FROM vaults v LEFT JOIN documents d ON d.vault_id = v.id
          WHERE ${visibleVaultSql("v", "$1")}
          GROUP BY v.id ORDER BY v.created_at DESC`,
        [ctx.user.id],
      )
    ).rows,
  );

  return (
    <div className="page">
      <div className="topbar">
        <span className="spacer" />
        {vaults.length > 0 && <NewVault />}
      </div>
      <div className="title-row">
        <h1 className="title">Vaults</h1>
      </div>
      <p className="lede">Secure project spaces for a matter or deal. Upload files, ask questions across them, and build review tables.</p>

      {!vaults.length && <EmptyState figure="vaults" title="No Vaults yet" action={<NewVault />} />}
      <div className="cards drawn">
        {vaults.map((v) => (
          <Link key={v.id} href={`/vault/${v.id}`} className="tile">
            <div className="tile-thumb">
              <Drawing figure="vaults" />
            </div>
            <div className="tile-body">
              <div className="tile-title">
                {v.name} {v.sample && <span className="pill amber">Sample</span>}
              </div>
              <div className="tile-meta">
                {v.docs} {v.docs === 1 ? "file" : "files"} · {size(Number(v.bytes))} · {v.visibility === "private" ? "Private" : "Firm"}
              </div>
              {(v.description || v.types.length > 0) && <div className="tile-desc">{v.description || v.types.slice(0, 3).join(", ")}</div>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
