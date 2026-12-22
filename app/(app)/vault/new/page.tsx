import { notFound } from "next/navigation";
import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { requireOpenMatter } from "@/lib/matters";
import { NewVaultWizard } from "@/components/NewVault";

export const metadata = { title: "New Vault · Whitlock" };

export default async function NewVaultPage({ searchParams }: { searchParams: Promise<{ matter?: string | string[] }> }) {
  const ctx = await requireOrgPage();
  const { matter } = await searchParams;
  const matterId = typeof matter === "string" ? matter : "";
  if (matterId) {
    try {
      await withOrg(ctx.org.id, (db) => requireOpenMatter(db, ctx.user.id, matterId));
    } catch (err) {
      if (err instanceof HttpError) notFound();
      throw err;
    }
  }
  return <NewVaultWizard matterId={matterId} />;
}
