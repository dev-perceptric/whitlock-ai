import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { HomePage } from "@/components/home/HomePage";
import { getOrgContext } from "@/lib/auth";
import { isSite } from "@/lib/site";

export const metadata: Metadata = {
  title: "Whitlock: AI for law firms that reads your legal files",
  description: "Add your contracts or case files and ask a question. Whitlock answers, and shows you the sentence it used. Watch the demo, or try it free for 14 days.",
};

/** People who are signed in go to their work. Everyone else gets the homepage, or the sign-in page if they came to the app's own address. */
export default async function Home() {
  if (await getOrgContext()) redirect("/chat");
  if (!isSite((await headers()).get("host") ?? "")) redirect("/login");
  return <HomePage />;
}
