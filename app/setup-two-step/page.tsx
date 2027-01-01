import { redirect } from "next/navigation";
import { getOrgContext } from "@/lib/auth";
import { AuthShell, SignOutButton } from "@/components/AuthForm";
import { TwoStepCard } from "@/components/Account";

export const metadata = { title: "Set up two-step sign-in · Whitlock" };

/** Shown when the firm requires two-step and this sign-in has not passed it. */
export default async function SetupTwoStepPage() {
  const ctx = await getOrgContext();
  if (!ctx) redirect("/login");
  if (!ctx.mfaSetupNeeded) redirect("/chat");
  return (
    <AuthShell title="Set up two-step sign-in" sub={`${ctx.org.name} requires a code from an authenticator app when you sign in.`}>
      <TwoStepCard required />
      <p className="muted small auth-foot">
        <SignOutButton next="/login">Sign out</SignOutButton>
      </p>
    </AuthShell>
  );
}
