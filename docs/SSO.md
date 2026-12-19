# Single sign-on

Firms can sign in with Microsoft, Google or their own SAML provider, and keep members in sync with SCIM. Everything is set up in **Settings → Single sign-on** (admins), and the last two steps need an owner.

## 1. Claim the email domain

1. Add the domain, for example `smithlaw.com`.
2. Add the TXT record Whitlock shows (`whitlock-verify=...`) on that domain at your DNS host.
3. Press **Verify**. DNS changes can take a few minutes.

Only one firm can verify a domain. Public email services (gmail.com, outlook.com and so on) cannot be claimed.

Tick **New people can join** to let anyone with that email join the firm as a member the first time they sign in with SSO. Leave it off to allow only people who were invited.

## 2. Microsoft and Google buttons

These use the same app keys as the file connectors (`MS_CLIENT_ID`, `GOOGLE_CLIENT_ID` and their secrets; see CONNECTORS.md). Add one more redirect URI to each app:

- Microsoft (Entra app registration → Authentication): `https://app.askwhitlock.com/api/sso/microsoft/callback`
- Google (OAuth client): `https://app.askwhitlock.com/api/sso/google/callback`

Matching rules:

- A Google account with a verified email signs in to the Whitlock account with that email.
- A Microsoft account is matched by email only on a domain the firm has verified, because a Microsoft tenant admin can set any email on an account.
- After the first sign-in the account is linked, so later sign-ins match even if the email changes.

## 3. SAML (Okta, Entra ID, Google Workspace)

In your identity provider, make a SAML app with:

| Setting | Value |
|---|---|
| Entity ID / Audience | shown in Settings (`.../api/sso/saml/<firm id>/metadata`) |
| Reply URL / ACS URL | shown in Settings (`.../api/sso/saml/<firm id>/acs`) |
| Name ID format | Email address |
| Attributes | `email` (or the standard email claim) and `displayName` (optional) |
| Signing | Sign the assertion (RSA-SHA256) |

Then download the provider's metadata XML and paste it into **Provider metadata XML**. People sign in from **Sign in with your firm's SSO** on the sign-in page by typing their work email.

Whitlock checks every response: the signature against the pasted certificate, the audience, the time window, that the email is on a verified domain of the same firm, and that the response was not used before.

## 4. Require SSO (owners)

Tick **Passwords stop working** and pick a break-glass owner. You must be signed in with SSO yourself to turn it on. When it is on:

- Password sign-in is refused for everyone except the break-glass owner.
- Existing password sessions and Word sign-ins end at once.
- Space guests are not affected. They keep using their one-time links.

## 5. SCIM user sync (owners)

Press **Make a token** and copy it (it is shown once). In the provider's provisioning settings use:

- Base URL: `https://app.askwhitlock.com/api/scim/v2`
- Auth: Bearer token (the token above)

Supported: create, read, filter by `userName eq "..."`, update the name, and deactivate or delete. Deactivating someone removes them from the firm and ends their sessions and Word sign-ins at once. Owners cannot be removed through SCIM. Groups are not synced yet.

## Testing

`DNS_SERVERS=127.0.0.1:5353` points domain checks at a test DNS server. `tests/helpers/fake-idp.cjs` makes signed SAML responses for tests.
