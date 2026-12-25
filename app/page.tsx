import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { HomePage } from "@/components/home/HomePage";
import { getOrgContext } from "@/lib/auth";
import { isSite } from "@/lib/site";

export const metadata: Metadata = {
  title: "Whitlock: the AI workspace for law firms",
  description: "Search matter files, compare contracts and prepare drafts, with answers your lawyers can verify at the source. Free for 14 days.",
};

/** People who are signed in go to their work. Everyone else gets the homepage, or the sign-in page if they came to the app's own address. */
export default async function Home() {
  if (await getOrgContext()) redirect("/chat");
  if (!isSite((await headers()).get("host") ?? "")) redirect("/login");
  return <HomePage />;
}
