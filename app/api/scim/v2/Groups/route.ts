import { LIST_SCHEMA, scimJson } from "@/lib/scim";
import { scimRoute } from "@/lib/scim-route";

/** Whitlock has no groups yet. An empty list keeps Entra ID's connection test happy. */
export const GET = scimRoute(async () => scimJson({ schemas: [LIST_SCHEMA], totalResults: 0, startIndex: 1, itemsPerPage: 0, Resources: [] }));
