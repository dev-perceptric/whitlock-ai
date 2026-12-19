import { redirect } from "next/navigation";
import { getOrgContext } from "@/lib/auth";
import { WordSignin } from "@/components/WordPane";

export const metadata = { title: "Sign in · Whitlock for Word" };

/** Opened in the Office sign-in dialog. Signed-out users sign in first, then come back here. */
export default async function WordSigninPage() {
  const ctx = await getOrgContext();
  if (!ctx) redirect("/login?next=/word/signin");
  return <WordSignin name={ctx.user.name} firm={ctx.org.name} />;
}
