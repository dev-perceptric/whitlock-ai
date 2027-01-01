import { createUser, listUsers, scimBody, scimJson } from "@/lib/scim";
import { scimBase, scimRoute } from "@/lib/scim-route";

const CREATED = 201;

export const GET = scimRoute(async (req, orgId) => scimJson(await listUsers(orgId, new URL(req.url), scimBase())));

export const POST = scimRoute(async (req, orgId) => scimJson(await createUser(orgId, await scimBody(req), scimBase()), CREATED));
