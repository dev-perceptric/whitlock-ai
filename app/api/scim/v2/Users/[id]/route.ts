import { getUser, patchUser, removeUser, replaceUser, scimBody, scimJson } from "@/lib/scim";
import { scimBase, scimRoute } from "@/lib/scim-route";

const NO_CONTENT = 204;

export const GET = scimRoute<{ id: string }>(async (_req, orgId, { id }) => scimJson(await getUser(orgId, id, scimBase())));

export const PUT = scimRoute<{ id: string }>(async (req, orgId, { id }) => scimJson(await replaceUser(orgId, id, await scimBody(req), scimBase())));

export const PATCH = scimRoute<{ id: string }>(async (req, orgId, { id }) => scimJson(await patchUser(orgId, id, await scimBody(req), scimBase())));

export const DELETE = scimRoute<{ id: string }>(async (_req, orgId, { id }) => {
  await removeUser(orgId, id);
  return new Response(null, { status: NO_CONTENT });
});
