import Link from "next/link";
import { requireOrgPage } from "@/lib/auth";
import { PasswordCard, SessionsCard, TwoStepCard } from "@/components/Account";
import { AnswerStyleCard } from "@/components/AnswerStyle";
import { MemoryCard } from "@/components/FirmProfile";
import { getStyle } from "@/lib/answer-style";
import { withOrg } from "@/lib/db";
import { listMemories, memoryOn } from "@/lib/firm-profile";

export const metadata = { title: "Account · Whitlock" };

export default async function AccountPage() {
  const ctx = await requireOrgPage();
  const memory = await withOrg(ctx.org.id, async (db) => ({ notes: await listMemories(db, ctx.user.id), on: await memoryOn(db, ctx.user.id), style: await getStyle(db, ctx.user.id) }));
  const notes = memory.notes.map((n) => ({ ...n, created_at: n.created_at.toISOString() }));
  return (
    <div className="page narrow">
      <div className="topbar">
        <span className="spacer" />
        <Link href="/account/activity" className="btn secondary">
          My activity
        </Link>
      </div>
      <div className="title-row">
        <h1 className="title">Account</h1>
      </div>
      <p className="lede">
        {ctx.user.name} · {ctx.user.email}
      </p>
      <div className="card" id="style">
        <h2>Answer style</h2>
        <AnswerStyleCard style={memory.style} />
      </div>
      <div className="card" id="memory">
        <h2>Memory</h2>
        <MemoryCard notes={notes} firmOn={memory.on.firm} mineOn={memory.on.mine} />
      </div>
      <div className="card">
        <h2>Two-step sign-in</h2>
        <TwoStepCard />
      </div>
      <div className="card">
        <h2>Where you&apos;re signed in</h2>
        <SessionsCard />
      </div>
      <div className="card">
        <h2>Password</h2>
        <PasswordCard />
      </div>
    </div>
  );
}
