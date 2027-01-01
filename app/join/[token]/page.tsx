import { getSignedIn } from "@/lib/auth";
import { peekMemberInvite } from "@/lib/accounts";
import { AuthShell, JoinForm } from "@/components/AuthForm";

export const metadata = { title: "Join a firm · Whitlock" };

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await peekMemberInvite(token);
  if (!invite) {
    return (
      <AuthShell title="This invite has ended" sub="It expired or was already used.">
        <p>Ask your firm to send a new invite.</p>
      </AuthShell>
    );
  }
  const signedIn = await getSignedIn();
  return <JoinForm token={token} firm={invite.firmName} email={invite.email} name={invite.name} hasAccount={invite.hasAccount} signedInAs={signedIn?.user.email ?? null} />;
}
