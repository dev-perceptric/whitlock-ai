# Connectors: Google Drive and Microsoft 365

Each person connects their own account in **Settings → Connected accounts**. They can then
use **Import** on any Vault they can edit. Imported files keep a link to where they came from.
Every hour Whitlock checks each linked file. When it changed, the new copy becomes a new version.

Disconnecting deletes the sign-in tokens. Imported files stay in their Vaults and stop syncing. Connect the
same account again and they pick up where they left off.

If the service is down for a while, the connection stays and Whitlock tries again at the next check. Only a
refused sign-in, or a new `CONNECTOR_KEY`, marks it "Connect again", and the person gets a notification.

## 1. Encryption key (needed for both)

Sign-in tokens are encrypted in the database with AES-256-GCM. Make a key once and keep it safe:

```bash
openssl rand -hex 32
```

Set it as `CONNECTOR_KEY` on the server. If the key is lost, everyone has to connect again.

## 2. Google Drive

1. In Google Cloud Console, create a project. Turn on the **Google Drive API** and the **Google Picker API**.
2. **OAuth consent screen**: add the scope `.../auth/drive.file`. This scope lets Whitlock read only the files a person picks.
3. **Credentials → OAuth client ID** (Web application):
   - Authorized JavaScript origin: `https://app.askwhitlock.com`
   - Authorized redirect URI: `https://app.askwhitlock.com/api/connectors/google/callback`
4. **Credentials → API key**: limit it to the Picker API and to the site `https://app.askwhitlock.com/*`.
5. Set these on the server:

| Variable | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret |
| `GOOGLE_API_KEY` | API key (for the Picker) |
| `GOOGLE_APP_ID` | The project number (for the Picker) |

Google Docs are imported as Word files.

## 3. Microsoft 365 (OneDrive and SharePoint)

1. In Microsoft Entra admin center, go to **App registrations → New registration**.
   - Supported account types: accounts in any organizational directory.
   - Redirect URI (Web): `https://app.askwhitlock.com/api/connectors/microsoft/callback`
2. **Certificates & secrets**: make a client secret.
3. **API permissions** (Microsoft Graph, delegated): `Files.Read.All`, `Sites.Read.All`, `Mail.Read`, `User.Read`, `offline_access`. `Mail.Read` is for inbox triage (see [OUTLOOK-ADDIN.md](OUTLOOK-ADDIN.md)). People who connected before it was added connect again once.
   A firm's IT admin may need to grant consent for their tenant.
4. Set these on the server:

| Variable | Value |
| --- | --- |
| `MS_CLIENT_ID` | Application (client) ID |
| `MS_CLIENT_SECRET` | Client secret value |
| `MS_TENANT` | Optional. Defaults to `common` (any work account). |

## iManage and NetDocuments

See [DMS.md](DMS.md).

## 4. Restart and check

Restart the app. In Settings, each service shows **Connect** once its variables and `CONNECTOR_KEY` are set.

## How it behaves

- Tokens are refreshed when they are about to run out. If refresh fails, the account shows
  **Reconnect** in Settings, and its files stop syncing until then.
- **Sync now** in Settings runs the check at once.
- Connect, import and disconnect are written to the audit log.
- `APP_URL` must be the public address, because it builds the redirect URIs.
