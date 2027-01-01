import { notFound } from "next/navigation";
import { Columns3, Download, FileSpreadsheet, FileText, MoreHorizontal, Quote } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { getReviewTable } from "@/lib/review";
import { ReviewGrid } from "@/components/ReviewGrid";
import { DeleteButton } from "@/components/forms";
import { SaveColumnSet } from "@/components/SaveColumnSet";
import { Crumbs } from "@/components/Crumbs";
import { Meta, MetaItem } from "@/components/Meta";
import { ToolMenu } from "@/components/ToolMenu";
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
        <Crumbs
          path={[
            { href: "/vault", label: "Vaults" },
            { href: `/vault/${id}`, label: data.table.vault_name },
          ]}
        />
        <span className="spacer" />
        <ToolMenu label="Download" icon={<Download size={15} />} testId="table-download">
          <a className="btn secondary" href={`/api/review-tables/${tableId}/export`}>
            <FileSpreadsheet size={15} /> Excel, with a Sources sheet
          </a>
          <a className="btn secondary" href={`/api/review-tables/${tableId}/export?format=csv`}>
            <FileText size={15} /> CSV
          </a>
        </ToolMenu>
        <ToolMenu iconOnly label="More" icon={<MoreHorizontal size={18} />} testId="table-more">
          <SaveColumnSet tableId={tableId} tableName={data.table.name} columnCount={data.columns.length} />
          {team.access.edit && <DeleteButton url={`/api/review-tables/${tableId}`} confirmText="Delete this review table?" redirectTo={`/vault/${id}`} label="Delete" />}
        </ToolMenu>
      </div>
      <div className="title-row">
        <h1 className="title">{data.table.name}</h1>
      </div>
      <Meta className="page-meta">
        <MetaItem icon={Columns3} label="Columns">
          {data.columns.length} {data.columns.length === 1 ? "column" : "columns"}
        </MetaItem>
        <MetaItem icon={Quote} label="How to check an answer">
          Click a cell to see the quote behind it
        </MetaItem>
      </Meta>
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
