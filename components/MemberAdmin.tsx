"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, LogOut, Send } from "lucide-react";
import { api } from "@/lib/client";
import { Select } from "./Select";
import { confirmBox, noticeBox } from "./Confirm";

/** Invite a member by email. Shows the link when email is not set up. */
export function InviteForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    setBusy(true);
    setError("");
    setSent("");
    setLink("");
    try {
      const res = await api<{ emailed: boolean; link: string | null }>("/api/org/members", { body });
      form.reset();
      setSent(String(body.email));
      setLink(res.link ?? "");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} data-testid="invite-form">
      {error && <div className="alert error">{error}</div>}
      {sent && !link && <div className="alert success">Invite sent to {sent}.</div>}
      {link && (
        <div className="alert warn" data-testid="invite-link">
          Email is not set up, so send {sent} this link yourself. It works for 7 days.
          <code className="secret">{link}</code>
        </div>
      )}
      <div className="invite-row">
        <div className="field">
          <label htmlFor="invite-email">Email</label>
          <input id="invite-email" name="email" type="email" required autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="invite-name">Name</label>
          <input id="invite-name" name="name" type="text" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="invite-role">Role</label>
          <Select id="invite-role" name="role" defaultValue="member" options={[{ value: "member", label: "Member" }, { value: "admin", label: "Admin" }]} />
        </div>
        <button className="btn" type="submit" disabled={busy}>
          <Send size={15} /> {busy ? "Sending..." : "Send invite"}
        </button>
      </div>
    </form>
  );
}

/** Re-send an invite with a fresh link. */
export function ResendInvite({ email, name, role }: { email: string; name: string; role: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function onClick() {
    setBusy(true);
    try {
      const res = await api<{ link: string | null }>("/api/org/members", { body: { email, name, role } });
      if (res.link) await noticeBox("Email is not set up, so please copy this link and send it yourself.", res.link);
      router.refresh();
    } catch (err) {
      await noticeBox((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className="btn ghost sm" onClick={onClick} disabled={busy}>
      {busy ? "..." : "Resend"}
    </button>
  );
}

/** Ends every sign-in of one member, including Word. */
export function SignOutMember({ userId, name }: { userId: string; name: string }) {
  const [done, setDone] = useState(false);
  async function onClick() {
    if (!(await confirmBox(`Sign ${name} out on every device?`, "Sign out"))) return;
    try {
      await api(`/api/org/members/${userId}/sessions`, { method: "DELETE" });
      setDone(true);
    } catch (err) {
      await noticeBox((err as Error).message);
    }
  }
  return (
    <button className="icon-btn" onClick={onClick} disabled={done} aria-label={done ? `${name} is signed out` : `Sign ${name} out on every device`} title={done ? "Signed out" : "Sign out on every device"}>
      {done ? <Check size={16} /> : <LogOut size={16} />}
    </button>
  );
}

type Security = { requireMfa: boolean; sessionHours: number; idleMinutes: number | null };

/** Firm sign-in rules. */
export function SecurityForm({ initial, adminHasTwoStep }: { initial: Security; adminHasTwoStep: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const idle = String(data.get("idleMinutes") ?? "");
    setMsg("");
    setError("");
    try {
      await api("/api/org/security", {
        method: "PATCH",
        body: { requireMfa: data.get("requireMfa") === "on", sessionHours: Number(data.get("sessionHours")), idleMinutes: idle ? Number(idle) : null },
      });
      setMsg("Saved.");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={onSubmit} data-testid="security-form">
      {msg && <div className="alert success">{msg}</div>}
      {error && <div className="alert error">{error}</div>}
      <label className="check">
        <input type="checkbox" name="requireMfa" defaultChecked={initial.requireMfa} /> Require two-step sign-in for everyone
      </label>
      {!adminHasTwoStep && <p className="hint">Turn on two-step for yourself in Account first, then sign in with it.</p>}
      <div className="grid-2 space-top">
        <div className="field">
          <label htmlFor="sec-hours">Sign out after (hours)</label>
          <input id="sec-hours" name="sessionHours" type="number" min={8} max={720} defaultValue={initial.sessionHours} required />
          <div className="hint">8 to 720. 720 is 30 days.</div>
        </div>
        <div className="field">
          <label htmlFor="sec-idle">Sign out when idle (minutes)</label>
          <input id="sec-idle" name="idleMinutes" type="number" min={15} max={10080} defaultValue={initial.idleMinutes ?? ""} placeholder="Off" />
          <div className="hint">Leave empty to turn off.</div>
        </div>
      </div>
      <button className="btn" type="submit">
        Save
      </button>
    </form>
  );
}
