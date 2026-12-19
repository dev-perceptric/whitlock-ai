import { scimJson, serviceProviderConfig } from "@/lib/scim";
import { scimRoute } from "@/lib/scim-route";

export const GET = scimRoute(async () => scimJson(serviceProviderConfig()));
