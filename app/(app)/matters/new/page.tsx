import { requireOrgPage } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { SIDE_SUGGESTIONS } from "@/lib/firm-profile";
import { firmPeople } from "@/lib/matters";
import { NewMatterWizard } from "@/components/NewMatter";

export const metadata = { title: "New matter · Whitlock" };

export default async function NewMatterPage() {
  const ctx = await requireOrgPage();
  const people = await withOrg(ctx.org.id, (db) => firmPeople(db, ctx.org.id));
  return <NewMatterWizard people={people.filter((p) => p.id !== ctx.user.id)} sides={SIDE_SUGGESTIONS} />;
}
