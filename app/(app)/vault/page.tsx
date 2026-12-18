import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { formatDate } from "@/lib/client";
import { QuickForm } from "@/components/forms";

export const metadata = { title: "Vault · Whitlock" };

export default async function VaultsPage() {
  const ctx = await requireOrgPage();
  const vaults = await withOrg(ctx.org.id, async (db) =>
    (
      await db.query<{ id: string; name: string; description: string; created_at: Date; docs: number }>(
        `SELECT v.id, v.name, v.description, v.created_at, count(d.id)::int AS docs
           FROM vaults v LEFT JOIN documents d ON d.vault_id = v.id
          GROUP BY v.id ORDER BY v.created_at DESC`,
      )
    ).rows,
  );

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Vault</h1>
          <div className="sub">Secure folders for a matter or project. Upload files, ask questions, and build review tables.</div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <QuickForm
          action="/api/vaults"
          inline
          submitLabel="Create Vault"
          redirectTo="/vault/{id}"
          fields={[
            { name: "name", label: "New Vault name", placeholder: "e.g. Acme v. Brightline – Discovery", required: true },
            { name: "description", label: "Description (optional)", placeholder: "What is in this Vault?" },
          ]}
        />
      </div>

      {vaults.length === 0 ? (
        <div className="empty">No Vaults yet. Create one above to upload your first files.</div>
      ) : (
        <div className="list">
          {vaults.map((v) => (
            <div className="list-item" key={v.id}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Link href={`/vault/${v.id}`} className="title">
                  {v.name}
                </Link>
                {v.description && <div className="muted small">{v.description}</div>}
              </div>
              <span className="badge">{v.docs} {v.docs === 1 ? "file" : "files"}</span>
              <span className="muted small">{formatDate(v.created_at)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
