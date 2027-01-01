"use client";

import { useCallback, useEffect, useState } from "react";
import { AtSign, Building2, KeyRound, Lock, RefreshCw } from "lucide-react";
import { api } from "@/lib/client";
import { Select } from "./Select";

type Domain = { id: string; domain: string; token: string; verified_at: string | null; auto_join: boolean };
type SsoState = {
  domains: Domain[];
  saml: { entityId: string; ssoUrl: string; enabled: boolean } | null;
  settings: { require_sso: boolean; break_glass_user: string | null; scim_on: boolean; ms_tenant_id: string | null };
  sp: { entityId: string; acsUrl: string; metadataUrl: string; scimUrl: string };
  sessionSso: boolean;
};
type Owner = { user_id: string; name: string; email: string };

function Copy({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <code className="secret" data-testid={testId}>
        {value}
      </code>
    </div>
  );
}

/** Email domains, SAML, require SSO and SCIM. Admins see it; owners can change the Microsoft tenant and the last two. */
export function SsoAdmin({ isOwner, owners }: { isOwner: boolean; owners: Owner[] }) {
  const [state, setState] = useState<SsoState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [scimToken, setScimToken] = useState("");

  const load = useCallback(async () => {
    try {
      setState(await api<SsoState>("/api/org/sso"));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function act(fn: () => Promise<unknown>, done = "") {
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(done);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!state) return <p className="muted">{error || "Loading..."}</p>;

  const addDomain = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const domain = new FormData(form).get("domain");
    act(async () => {
      await api("/api/org/sso/domains", { body: { domain } });
      form.reset();
    }, "Domain added. Add the TXT record, then press Verify.");
  };

  const saveSaml = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget).entries());
    act(() => api("/api/org/sso/saml", { method: "PUT", body }), "SAML saved.");
  };

  const saveTenant = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const tenantId = new FormData(e.currentTarget).get("tenantId");
    act(() => api("/api/org/sso/microsoft", { method: "PUT", body: { tenantId } }), tenantId ? "Microsoft tenant saved." : "Microsoft tenant removed.");
  };

  const saveRequire = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    act(() => api("/api/org/sso", { method: "PATCH", body: { requireSso: data.get("requireSso") === "on", breakGlass: data.get("breakGlass") } }), "Saved.");
  };

  const toggleJoin = (id: string, on: boolean) => {
    setState({ ...state, domains: state.domains.map((x) => (x.id === id ? { ...x, auto_join: on } : x)) });
    act(() => api(`/api/org/sso/domains/${id}`, { method: "PATCH", body: { autoJoin: on } }));
  };

  const makeToken = () =>
    act(async () => {
      setScimToken((await api<{ token: string }>("/api/org/sso/scim", { body: {} })).token);
    });

  return (
    <div data-testid="sso-admin">
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert success">{notice}</div>}

      <h3 className="sub-head">
        <AtSign size={15} aria-hidden /> Email domains
      </h3>
      <p className="hint">Prove your firm owns its email domain. Then people with that email can sign in with Google or your SAML provider, and with Microsoft once the tenant ID below is set.</p>
      {state.domains.length > 0 && (
        <table className="dtable space-bottom" data-testid="domains">
          <tbody>
            {state.domains.map((d) => (
              <tr key={d.id}>
                <td>
                  <div>{d.domain}</div>
                  {!d.verified_at && (
                    <div className="small muted">
                      Add a TXT record on {d.domain}: <code className="secret">{d.token}</code>
                    </div>
                  )}
                </td>
                <td>{d.verified_at ? <span className="pill green">Verified</span> : <span className="pill">Waiting</span>}</td>
                <td>
                  {d.verified_at && (
                    <label className="check small">
                      <input type="checkbox" checked={d.auto_join} onChange={(e) => toggleJoin(d.id, e.target.checked)} />
                      New people can join
                    </label>
                  )}
                </td>
                <td className="num">
                  {!d.verified_at && (
                    <button className="btn secondary sm" onClick={() => act(() => api(`/api/org/sso/domains/${d.id}/verify`, { body: {} }), `${d.domain} is verified.`)}>
                      Verify
                    </button>
                  )}
                  <button className="btn ghost sm" onClick={() => act(() => api(`/api/org/sso/domains/${d.id}`, { method: "DELETE" }))}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form onSubmit={addDomain} className="row space-bottom">
        <input name="domain" type="text" placeholder="smithlaw.com" aria-label="Domain" required className="grow" />
        <button className="btn secondary" type="submit">
          Add domain
        </button>
      </form>

      <h3 className="sub-head">
        <Building2 size={15} aria-hidden /> Microsoft sign-in
      </h3>
      <p className="hint">Whitlock matches a Microsoft account to your firm only when it comes from your own Microsoft organization. Find the tenant ID on the Overview page of the Microsoft Entra admin center.</p>
      {isOwner ? (
        <form onSubmit={saveTenant} className="row space-bottom" data-testid="ms-tenant">
          <input name="tenantId" type="text" placeholder="72f988bf-86f1-41af-91ab-2d7cd011db47" aria-label="Microsoft tenant ID" defaultValue={state.settings.ms_tenant_id ?? ""} className="grow" />
          <button className="btn secondary" type="submit">
            Save
          </button>
        </form>
      ) : (
        <p>{state.settings.ms_tenant_id ? <code className="secret">{state.settings.ms_tenant_id}</code> : "No tenant ID yet. The firm's owner can add one."}</p>
      )}

      <h3 className="sub-head">
        <KeyRound size={15} aria-hidden /> SAML provider
      </h3>
      <p className="hint">For Okta, Entra ID or Google Workspace. Give your provider these values, then paste its metadata below.</p>
      <Copy label="Entity ID (audience)" value={state.sp.entityId} />
      <Copy label="Reply URL (ACS)" value={state.sp.acsUrl} testId="acs-url" />
      {state.saml && (
        <p>
          <span className="pill green">On</span> Signing in through {state.saml.entityId || state.saml.ssoUrl}
        </p>
      )}
      <form onSubmit={saveSaml} className="space-bottom" data-testid="saml-form">
        <div className="field">
          <label htmlFor="saml-metadata">Provider metadata XML</label>
          <textarea id="saml-metadata" name="metadata" rows={4} placeholder="<EntityDescriptor ..." />
        </div>
        <button className="btn secondary" type="submit">
          Save SAML
        </button>
        {state.saml && isOwner && (
          <button className="btn ghost" type="button" onClick={() => act(() => api("/api/org/sso/saml", { method: "DELETE" }), "SAML removed.")}>
            Remove
          </button>
        )}
      </form>

      {isOwner && (
        <>
          <h3 className="sub-head">
            <Lock size={15} aria-hidden /> Require single sign-on
          </h3>
          <form onSubmit={saveRequire} className="space-bottom" data-testid="require-sso">
            <label className="check">
              <input type="checkbox" name="requireSso" defaultChecked={state.settings.require_sso} /> Passwords stop working. Everyone signs in with SSO.
            </label>
            <div className="field space-top">
              <label htmlFor="break-glass">Break-glass owner (can still use a password if SSO is down)</label>
              <Select id="break-glass" name="breakGlass" defaultValue={state.settings.break_glass_user ?? owners[0]?.user_id} options={owners.map((o) => ({ value: o.user_id, label: `${o.name} (${o.email})` }))} />
            </div>
            {!state.sessionSso && <p className="hint">Sign in with SSO yourself before you require it.</p>}
            <button className="btn secondary" type="submit">
              Save
            </button>
          </form>

          <h3 className="sub-head">
            <RefreshCw size={15} aria-hidden /> User sync (SCIM)
          </h3>
          <p className="hint">Your provider can add and remove members. Removing someone signs them out at once.</p>
          <Copy label="SCIM base URL" value={state.sp.scimUrl} />
          {scimToken && (
            <div className="alert warn" data-testid="scim-token">
              Copy this token now. It will not be shown again.
              <code className="secret">{scimToken}</code>
            </div>
          )}
          <div className="row">
            <button className="btn secondary" onClick={makeToken} data-testid="scim-new">
              {state.settings.scim_on ? "Make a new token" : "Make a token"}
            </button>
            {state.settings.scim_on && (
              <button className="btn ghost" onClick={() => act(() => api("/api/org/sso/scim", { method: "DELETE" }), "SCIM token revoked.")}>
                Revoke
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
