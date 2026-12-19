import { canEditVault } from "@/lib/access";
import { createChat } from "@/lib/chats";
import { isUuid, withOrg } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { createDdPlan } from "@/lib/task-plans";
import { NO_SOURCES } from "@/lib/sources";
import { json, route } from "@/lib/http";

/** Start the due diligence memo: a new thread on this Vault with the built-in plan, ready to approve. */
export const POST = route<{ id: string }>(async (_req, ctx, { id }) => {
  // The plan builds a review table and saves the memo here, so it needs edit rights.
  if (!isUuid(id) || !(await withOrg(ctx.org.id, (db) => canEditVault(db, ctx.user.id, id)))) throw notFound("Vault");
  const chatId = await createChat(ctx.org.id, ctx.user.id, id, "Due diligence memo", NO_SOURCES);
  const plan = await createDdPlan(ctx.org.id, ctx.user.id, chatId);
  return json({ chatId, planId: plan.id });
});
