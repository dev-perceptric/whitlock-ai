import { json, route } from "@/lib/http";
import { receiveData } from "@/lib/uploads";

/** Local disk storage: the browser PUTs one file's bytes here. With cloud storage it goes straight to the bucket. */
export const PUT = route<{ id: string }>(async (req, ctx, { id }) => {
  await receiveData(ctx.org.id, ctx.user.id, id, req.body);
  return json({ ok: true });
});
