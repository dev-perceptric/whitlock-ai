import { Logo } from "@/components/Logo";
import { Agree } from "@/components/AuthForm";
import { peekInvite } from "@/lib/spaces";

export const metadata = { title: "Your invite · Whitlock" };
export const dynamic = "force-dynamic";

/**
 * The page an invite link opens. Opening it does not use the link up (email
 * scanners open links too); the button below does.
 */
export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = await peekInvite(token);
  return (
    <main className="auth guest-auth">
      <div className="auth-form">
        <div className="auth-box">
          <div className="brand"><Logo /></div>
          {invite ? (
            <>
              <h1>{invite.spaceName}</h1>
              <p className="auth-sub">
                {invite.firmName} shared this Space with {invite.email}. The link works once, so open it on the device you will use.
              </p>
              <form method="post" action="/api/invite">
                <input type="hidden" name="token" value={token} />
                <Agree by="opening the Space" />
                <button className="btn" type="submit">
                  Open the Space
                </button>
              </form>
            </>
          ) : (
            <>
              <h1>{token === "signed-out" ? "You are signed out" : "This link no longer works"}</h1>
              <p className="auth-sub">Invite links work once and expire after 7 days. Ask the person who invited you to send a new one.</p>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
