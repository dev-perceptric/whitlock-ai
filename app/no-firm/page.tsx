import { redirect } from "next/navigation";
import { getOrgContext, getSignedIn } from "@/lib/auth";
import { AuthShell, SignOutButton } from "@/components/AuthForm";

export const metadata = { title: "No firm yet · Whitlock" };

/** For someone who can sign in but belongs to no firm, such as a person who was removed from their last one. */
export default async function NoFirmPage() {
  if (await getOrgContext()) redirect("/chat");
  const signedIn = await getSignedIn();
  if (!signedIn) redirect("/login");
  return (
    <AuthShell title="You're not in a firm right now" sub={`You're signed in as ${signedIn.user.email}.`}>
      <p>To join a firm, open the invite link it sent you. If you don&apos;t have one, ask an admin there to invite {signedIn.user.email}.</p>
      <SignOutButton next="/login">Sign out</SignOutButton>
    </AuthShell>
  );
}
