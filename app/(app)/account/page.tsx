import { requireOrgPage } from "@/lib/auth";
import { PasswordCard, SessionsCard, TwoStepCard } from "@/components/Account";

export const metadata = { title: "Account · Whitlock" };

export default async function AccountPage() {
  const ctx = await requireOrgPage();
  return (
    <div className="page narrow">
      <div className="title-row">
        <h1 className="title">Account</h1>
      </div>
      <p className="lede">
        {ctx.user.name} · {ctx.user.email}
      </p>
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
