import "server-only";
import { audit } from "./audit";
import type { Db } from "./db";
import { sideInput } from "./firm-profile";
import { injuryInput, saveInjuryCase, startInjuryCase } from "./injury";
import { matterInput, setTeam, teamInput } from "./matters";

/**
 * Open a matter with everything the setup wizard asked for. The person who opens it leads it.
 * Kind "injury" also sets up the case, its records Vault and its details. Call it in one
 * transaction, so a refused detail leaves no half-made matter behind.
 */
export async function openMatter(db: Db, orgId: string, userId: string, body: Record<string, unknown>): Promise<string> {
  const input = matterInput(body);
  const r = await db.query<{ id: string }>("INSERT INTO matters (org_id, number, name, client, client_side, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id", [
    orgId,
    input.number,
    input.name,
    input.client,
    sideInput(body.client_side),
    userId,
  ]);
  const matterId = r.rows[0].id;
  await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role, added_by) VALUES ($1, $2, $3, 'lead', $3)", [orgId, matterId, userId]);
  await audit(db, orgId, userId, "matter.created", input.name, { matterId, number: input.number });
  const others = teamInput(body.members).filter((m) => m.userId !== userId);
  if (others.length) await setTeam(db, orgId, userId, { id: matterId, name: input.name }, [{ userId, role: "lead" }, ...others]);
  if (body.kind !== "injury") return matterId;
  await startInjuryCase(db, orgId, userId, matterId);
  // Only the case's own fields: its Vault was made above.
  if (body.injury && typeof body.injury === "object") await saveInjuryCase(db, orgId, userId, matterId, injuryInput(body.injury as Record<string, unknown>));
  return matterId;
}
