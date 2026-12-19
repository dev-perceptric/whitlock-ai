import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { vaultAccess } from "@/lib/access";
import { requireOrgPage } from "@/lib/auth";
import { getChecklist } from "@/lib/checklist";
import { withOrg } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { getVault } from "@/lib/vaults";
import { ChecklistTable } from "@/components/Checklist";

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
        <div className="crumb">
          <Link href={`/vault/${vault.id}/documents/${list.document_id}`} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href={`/vault/${vault.id}`}>{vault.name}</Link>
          <ChevronRight size={14} />
          <Link href={`/vault/${vault.id}/documents/${list.document_id}`}>{list.filename}</Link>
          <ChevronRight size={14} />
          <span className="here">Closing checklist</span>
        </div>
      </div>
      <div className="title-row">
        <h1 className="title">Closing checklist</h1>
      </div>
      <p className="lede">Every document, signature, consent, filing, payment and condition the agreement requires to close. Each section number opens the agreement at that page.</p>
      <ChecklistTable initial={JSON.parse(JSON.stringify(list))} canEdit={access.edit && !access.closed} />
    </div>
  );
}
