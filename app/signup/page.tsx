import { redirect } from "next/navigation";
import { getOrgContext } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";

export const metadata = { title: "Create workspace · Whitlock" };

export default async function SignupPage() {
  if (await getOrgContext()) redirect("/matters");
  return <AuthForm mode="signup" />;
}
