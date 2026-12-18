import Link from "next/link";
import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { getReviewTable } from "@/lib/review";
import { ReviewGrid } from "@/components/ReviewGrid";
import { DeleteButton } from "@/components/forms";

export default async function ReviewPage({ params }: { params: Promise<{ id: string; tableId: string }> }) {
  const { id, tableId } = await params;
  const ctx = await requireOrgPage();
  const data = await getReviewTable(ctx.org.id, tableId);
  if (!data || data.table.vault_id !== id) notFound();

  return (
    <div className="page wide">
      <div className="crumbs">
        <Link href="/vault">Vault</Link> / <Link href={`/vault/${id}`}>{data.table.vault_name}</Link> /
      </div>
      <div className="page-head">
        <div>
          <h1>{data.table.name}</h1>
          <div className="sub">Add a column for each question. Whitlock answers it for every file, with the quote and page.</div>
        </div>
        <DeleteButton url={`/api/review-tables/${tableId}`} confirmText="Delete this review table?" redirectTo={`/vault/${id}`} label="Delete table" />
      </div>
      <ReviewGrid tableId={tableId} vaultId={id} columns={data.columns} docs={data.documents} cells={data.cells} />
    </div>
  );
}
