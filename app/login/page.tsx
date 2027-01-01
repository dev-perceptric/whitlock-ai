import { redirect } from "next/navigation";
import { getOrgContext, getSignedIn } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { oidcButtons } from "@/lib/sso";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Sign in · Whitlock" };

const ERROR_MAX = 300;

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; sso_error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getOrgContext()) redirect(next);
  // Signed in without a firm: an invite link still opens, and anything else needs one first.
  if (await getSignedIn()) redirect(next.startsWith("/join/") ? next : "/no-firm");
  return <AuthForm mode="login" next={next} sso={oidcButtons()} problem={(sp.sso_error ?? "").slice(0, ERROR_MAX)} />;
}
