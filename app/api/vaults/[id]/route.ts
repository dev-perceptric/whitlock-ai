import { requireDoc, requireFolder, requireTable, requireVault } from "@/lib/access";
import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteFile } from "@/lib/storage";
import { getVault } from "@/lib/vaults";
import { HttpError, json, route } from "@/lib/http";

// Only the Vault's creator or a firm admin can delete it.
export const DELETE = route<{ id: string }>(
  async (_req, ctx, { id }) => {
    const keys = await withOrg(ctx.org.id, async (db) => {
      await requireVault(db, ctx.user.id, id, "manage");
      const vault = await getVault(db, id);
      if (!vault) throw new HttpError(404, "Vault not found.");
      const docs = await db.query<{ storage_key: string }>(
        `SELECT storage_key FROM documents WHERE vault_id = $1
         UNION ALL
         SELECT v.storage_key FROM document_versions v JOIN documents d ON d.id = v.document_id WHERE d.vault_id = $1
         UNION ALL
         SELECT storage_key FROM upload_items WHERE vault_id = $1 AND status IN ('waiting', 'uploaded', 'processing', 'failed')`,
        [id],
      );
      await db.query("DELETE FROM vaults WHERE id = $1", [id]);
      await audit(db, ctx.org.id, ctx.user.id, "vault.deleted", vault.name, { vaultId: id });
      return docs.rows.map((d) => d.storage_key).filter(Boolean);
    });
    await Promise.all(keys.map((k) => deleteFile(k)));
    return json({ ok: true });
  },
);
