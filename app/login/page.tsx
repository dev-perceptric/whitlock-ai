import { redirect } from "next/navigation";
import { getOrgContext } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Sign in · Whitlock" };

export default async function LoginPage() {
  if (await getOrgContext()) redirect("/chat");
  return <AuthForm mode="login" />;
}
