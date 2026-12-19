import { redirect } from "next/navigation";
import { getOrgContext } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Sign in · Whitlock" };

/** Only paths inside this site, so the link cannot send people elsewhere. */
function safeNext(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/chat";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getOrgContext()) redirect(next);
  return <AuthForm mode="login" next={next} />;
}
