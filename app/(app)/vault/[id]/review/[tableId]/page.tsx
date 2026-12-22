import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Download } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { getReviewTable } from "@/lib/review";
import { ReviewGrid } from "@/components/ReviewGrid";
import { DeleteButton } from "@/components/forms";
import { SaveColumnSet } from "@/components/SaveColumnSet";
import { withOrg } from "@/lib/db";
import { ensureLibrary, listColumnSets } from "@/lib/library";
import { isUuid } from "@/lib/db";
import { vaultAccess } from "@/lib/access";
import { markRead } from "@/lib/notifications";
import { tableLink, teamMembers, teamState } from "@/lib/review-team";

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; tableId: string }>;
  searchParams: Promise<{ doc?: string; col?: string }>;
}) {
  const { id, tableId } = await params;
  const { doc, col } = await searchParams;
  const ctx = await requireOrgPage();
  const data = await getReviewTable(ctx.org.id, ctx.user.id, tableId);
  if (!data || data.table.vault_id !== id) notFound();
  await ensureLibrary(ctx.org.id);
  const sets = await withOrg(ctx.org.id, listColumnSets);
  const team = await withOrg(ctx.org.id, async (db) => {
    // Opening the table clears the notifications that point at it.
    await markRead(db, ctx.user.id, tableLink(data.table));
    return {
      access: await vaultAccess(db, ctx.user.id, id),
      members: await teamMembers(db, ctx.org.id, id),
      state: await teamState(db, tableId),
    };
  });
  const initialOpen = isUuid(doc) ? { doc, col: isUuid(col) ? col : null } : null;

  return (
    <div className="page full">
      <div className="topbar">
        <div className="crumb">
          <Link href={`/vault/${id}`} className="back" aria-label="Back">
            <ArrowLeft size={17} />
          </Link>
          <Link href="/vault">Vaults</Link>
          <ChevronRight size={14} />
          <Link href={`/vault/${id}`}>{data.table.vault_name}</Link>
          <ChevronRight size={14} />
          <span className="here">{data.table.name}</span>
        </div>
        <span className="spacer" />
        <SaveColumnSet tableId={tableId} tableName={data.table.name} columnCount={data.columns.length} />
        <a className="btn secondary" href={`/api/review-tables/${tableId}/export`}>
          <Download size={15} /> Excel
        </a>
        <a className="btn secondary" href={`/api/review-tables/${tableId}/export?format=csv`}>
          <Download size={15} /> CSV
        </a>
        <DeleteButton url={`/api/review-tables/${tableId}`} confirmText="Delete this review table?" redirectTo={`/vault/${id}`} label="Delete" />
      </div>
      <div className="title-row">
        <h1 className="title">{data.table.name}</h1>
        <span className="title-meta">
          {data.documents.length} {data.documents.length === 1 ? "file" : "files"} · {data.columns.length} {data.columns.length === 1 ? "column" : "columns"}
        </span>
      </div>
      <p className="lede">Each column is a question. Whitlock answers it for every file, with the exact quote and page. Click a cell to check the source.</p>
      <ReviewGrid tableId={tableId} vaultId={id} columns={data.columns} docs={data.documents} cells={data.cells} rows={data.rows} sets={sets.map((x) => ({ id: x.id, name: x.name, description: x.description }))}
        me={ctx.user.id}
        canEdit={team.access.edit}
        team={team.members}
        assignments={team.state.assignments}
        comments={team.state.comments}
        editors={team.state.editors}
        initialOpen={initialOpen}
      />
    </div>
  );
}
