import { requireVault } from "@/lib/access";
import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { DOCX_MIME, safeFilename, tableToDocx } from "@/lib/docx";
import { chronologyRows, listEntities, listFacts } from "@/lib/facts";
import { fileResponse, route } from "@/lib/http";
import { getVault } from "@/lib/vaults";

const WIDTHS = [14, 44, 18, 24];

/** The chronology as a Word table: one row per event, each with its citation. */
export const GET = route<{ id: string }>(async (req, ctx, { id }) => {
  const sp = new URL(req.url).searchParams;
  const filter = { person: sp.get("person") ?? "", issue: sp.get("issue") ?? "" };
  const data = await withOrg(ctx.org.id, async (db) => {
    await requireVault(db, ctx.user.id, id, "see");
    const vault = await getVault(db, id);
    const facts = await listFacts(db, id, filter);
    const who = filter.person ? (await listEntities(db, id)).find((e) => e.id === filter.person)?.name : "";
    await audit(db, ctx.org.id, ctx.user.id, "facts.exported", vault?.name ?? id, { vaultId: id, rows: facts.length });
    return { name: vault?.name ?? "Vault", facts, who };
  });
  const scope = [data.who && `about ${data.who}`, filter.issue && `on ${filter.issue}`].filter(Boolean).join(", ");
  const buf = await tableToDocx({
    title: `Chronology: ${data.name}`,
    subtitle: `${data.facts.length} events${scope ? `, ${scope}` : ""}. Each source is the file and page that shows it.`,
    headers: ["Date", "Event", "People", "Source"],
    widths: WIDTHS,
    rows: chronologyRows(data.facts),
  });
  return fileResponse(buf, safeFilename(`Chronology - ${data.name}`, ".docx"), DOCX_MIME);
});
