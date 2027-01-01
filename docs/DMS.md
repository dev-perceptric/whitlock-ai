# iManage and NetDocuments

Whitlock connects to the two document systems most large firms use. Each person signs in with
their own account, so their permissions in iManage or NetDocuments still apply.

## What people can do

- **Connect** in Settings → Connected accounts.
- **Import** files from any workspace or folder into a Vault. Each file keeps its document number
  and version, for example "iManage 1001.3" or "NetDocuments 4824-1234-5678 v2".
- **Link a matter to its workspace** on the matter page (Document management). Search defaults to
  the matter number. New files in the workspace come into the chosen Vault every hour. The Vault
  sits under the matter, so the matter's ethical walls apply to every imported file.
- Each check brings in up to 500 new files, and the next checks bring the rest. A file you delete from
  the Vault stays deleted; import it by hand to get it back. If the Vault moves to another matter, new
  files stop coming in until you link the workspace again.
- **New versions** saved in iManage or NetDocuments show up in Whitlock as a new version of the same
  file within the hour. "Sync now" in Settings checks at once.
- **Save back.** On a file page, "Save to iManage" (or NetDocuments) saves the current Whitlock
  version as the next version there. A file that did not come from there, such as a Whitlock draft
  in a linked matter's Vault, is saved as a new document in the workspace's Documents folder
  (or its first folder).
- **From Word.** The add-in's Save tab saves the open document, tracked changes included, as a new
  Whitlock version and the next iManage or NetDocuments version.

## Set up iManage Work

1. In iManage Control Center, register an application (Settings → Applications). Redirect URI:
   `https://app.askwhitlock.com/api/connectors/imanage/callback`. Ask for the `user` scope.
2. Each firm's iManage admin enables the application for their customer.
3. Set on the server:

| Variable | Value |
| --- | --- |
| `IMANAGE_CLIENT_ID` | Application client id |
| `IMANAGE_CLIENT_SECRET` | Application client secret |
| `IMANAGE_URL` | Optional. Defaults to `https://cloudimanage.com`. |

After sign-in, Whitlock reads the person's customer id and preferred library from iManage and
saves them with the connection.

## Set up NetDocuments

1. In the NetDocuments developer portal, register a REST API client. Redirect URI:
   `https://app.askwhitlock.com/api/connectors/netdocuments/callback`. Scopes: `read edit`.
2. Set on the server:

| Variable | Value |
| --- | --- |
| `NETDOCS_CLIENT_ID` | Client id |
| `NETDOCS_CLIENT_SECRET` | Client secret |
| `NETDOCS_AUTH_URL` | Optional. Defaults to the US sign-in page, `https://vault.netvoyage.com/neWeb2/OAuth.aspx`. |
| `NETDOCS_API_URL` | Optional. Defaults to `https://api.vault.netvoyage.com`. Set both for EU, AU or DE firms. |

`CONNECTOR_KEY` must be set too (see [CONNECTORS.md](CONNECTORS.md)).

## Check before go-live

Both vendors keep their API reference behind a partner sign-in, so it could not be read while
building this. These parts are confirmed from public sources:

- iManage: OAuth at `/auth/oauth2/authorize` and `/auth/oauth2/token`, and Work API paths under
  `/work/api/v2/customers/{customer}/libraries/{library}/...`, including `/workspaces?name=`.
- NetDocuments: sign-in page `neWeb2/OAuth.aspx`, token URL `/v1/OAuth`, API host
  `api.vault.netvoyage.com`, and the scope names.

Every other path is a best guess and sits in one place: `IMANAGE_PATHS` and `NETDOCS_PATHS` in
`lib/dms-drivers.ts`. With a sandbox account, check:

- iManage: the discovery call (`GET /api`) and its `customer_id` and library fields; workspace
  children; folder children and documents; document versions (list and create); download; upload
  into a folder; the multipart part names (`profile`, `file`) and profile fields; and that lists take
  `limit` and `offset`, which Whitlock uses to read folders with more than 200 items.
- NetDocuments: user info; cabinets; the workspace search in a cabinet; folder content; document
  info and its `version` field; download; new version; upload into a folder; and whether the token
  call takes the client id and secret as HTTP Basic auth. Also check that lists take `$top` and `$skip`.

The tests in `tests/dms.test.ts` and the e2e run use fake servers built to these paths, so a path
change there needs the same change in the fakes.
