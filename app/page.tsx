import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { HomePage } from "@/components/home/HomePage";
import { getOrgContext } from "@/lib/auth";
import { isSite } from "@/lib/site";

export const metadata: Metadata = {
  title: "Whitlock: hand it the file, get back the work",
  description: "An AI workspace for law firms. It reads your case files and drafts the paperwork, and it shows you the page behind each answer. Free for 14 days, with no card needed.",
};

/** People who are signed in go to their work. Everyone else gets the homepage, or the sign-in page if they came to the app's own address. */
export default async function Home() {
  if (await getOrgContext()) redirect("/chat");
  if (!isSite((await headers()).get("host") ?? "")) redirect("/login");
  return <HomePage />;
}
