import { Activity, AtSign, Brain, KeyRound, MonitorSmartphone, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react";
import { requireOrgPage } from "@/lib/auth";
import { PasswordCard, SessionsCard, TwoStepCard } from "@/components/Account";
import { AnswerStyleCard } from "@/components/AnswerStyle";
import { MemoryCard } from "@/components/FirmProfile";
import { getStyle } from "@/lib/answer-style";
import { Meta, MetaItem } from "@/components/Meta";
import { Sections } from "@/components/Sections";
import { withOrg } from "@/lib/db";
import { listMemories, memoryOn } from "@/lib/firm-profile";

export const metadata = { title: "Account · Whitlock" };

const ICON = 16;
const HEAD_ICON = 17;

export default async function AccountPage() {
  const ctx = await requireOrgPage();
  const memory = await withOrg(ctx.org.id, async (db) => ({ notes: await listMemories(db, ctx.user.id), on: await memoryOn(db, ctx.user.id), style: await getStyle(db, ctx.user.id) }));
  const notes = memory.notes.map((n) => ({ ...n, created_at: n.created_at.toISOString() }));
  return (
    <div className="page">
      <div className="title-row">
        <h1 className="title">Account</h1>
      </div>
      <Meta className="page-meta">
        <MetaItem icon={UserRound} label="Name">
          {ctx.user.name}
        </MetaItem>
        <MetaItem icon={AtSign} label="Email">
          {ctx.user.email}
        </MetaItem>
      </Meta>
      <Sections
        label="Account"
        links={[{ href: "/account/activity", label: "My activity", icon: <Activity size={ICON} /> }]}
        tabs={[
          {
            id: "style",
            label: "Answers",
            icon: <SlidersHorizontal size={ICON} />,
            body: (
              <div className="card">
                <h2>
                  <SlidersHorizontal size={HEAD_ICON} aria-hidden /> Answer style
                </h2>
                <AnswerStyleCard style={memory.style} />
              </div>
            ),
          },
          {
            id: "memory",
            label: "Memory",
            icon: <Brain size={ICON} />,
            body: (
              <div className="card">
                <h2>
                  <Brain size={HEAD_ICON} aria-hidden /> Memory
                </h2>
                <MemoryCard notes={notes} firmOn={memory.on.firm} mineOn={memory.on.mine} />
              </div>
            ),
          },
          {
            id: "security",
            label: "Security",
            icon: <ShieldCheck size={ICON} />,
            body: (
              <>
                <div className="card">
                  <h2>
                    <ShieldCheck size={HEAD_ICON} aria-hidden /> Two-step sign-in
                  </h2>
                  <TwoStepCard />
                </div>
                <div className="card">
                  <h2>
                    <KeyRound size={HEAD_ICON} aria-hidden /> Password
                  </h2>
                  <PasswordCard />
                </div>
              </>
            ),
          },
          {
            id: "devices",
            label: "Devices",
            icon: <MonitorSmartphone size={ICON} />,
            body: (
              <div className="card">
                <h2>
                  <MonitorSmartphone size={HEAD_ICON} aria-hidden /> Where you&apos;re signed in
                </h2>
                <SessionsCard />
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
