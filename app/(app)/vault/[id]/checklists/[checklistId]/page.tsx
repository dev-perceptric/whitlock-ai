import { notFound } from "next/navigation";
import { vaultAccess } from "@/lib/access";
import { requireOrgPage } from "@/lib/auth";
import { getChecklist } from "@/lib/checklist";
import { withOrg } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { getVault } from "@/lib/vaults";
import { ChecklistTable } from "@/components/Checklist";
import { Crumbs } from "@/components/Crumbs";

export const metadata = { title: "Closing checklist · Whitlock" };

export default async function ChecklistPage({ params }: { params: Promise<{ id: string; checklistId: string }> }) {
  const { id, checklistId } = await params;
  const ctx = await requireOrgPage();
  const data = await withOrg(ctx.org.id, async (db) => {
    const vault = await getVault(db, id);
    if (!vault) return null;
    const access = await vaultAccess(db, ctx.user.id, id);
    if (!access.see) return null;
    try {
      const list = await getChecklist(db, ctx.user.id, checklistId);
      return list.vault_id === id ? { vault, access, list } : null;
    } catch (err) {
      if (err instanceof HttpError) return null;
      throw err;
    }
  });
  if (!data) notFound();
  const { vault, access, list } = data;
  return (
    <div className="page" style={{ maxWidth: 1240 }}>
      <div className="topbar">
        <Crumbs
          path={[
            { href: `/vault/${vault.id}`, label: vault.name },
            { href: `/vault/${vault.id}/documents/${list.document_id}`, label: list.filename },
          ]}
        />
      </div>
      <div className="title-row">
        <h1 className="title">Closing checklist</h1>
      </div>
      <p className="lede">Everything the agreement requires to close. A section number opens the agreement at that page.</p>
      <ChecklistTable initial={JSON.parse(JSON.stringify(list))} canEdit={access.edit && !access.closed} />
    </div>
  );
}
