import { requireOrgPage } from "@/lib/auth";
import { getFirmSettings } from "@/lib/orgs";

/** Spaces pages show a notice when an admin has turned Spaces off. */
export default async function SpacesLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrgPage();
  const settings = await getFirmSettings(ctx.org.id);
  if (settings.spaces) return children;
  return (
    <div className="page narrow">
      <h1 className="title">Spaces</h1>
      <div className="alert warn" data-testid="switched-off">
        Spaces is turned off for this firm. An admin can turn it on in Settings.
      </div>
    </div>
  );
}
