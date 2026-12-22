import { getChat, parseSources, streamMessage, type ChatEvent } from "@/lib/chats";
import { AiError, parseSpeed } from "@/lib/ai";
import { fileIds } from "@/lib/chat-files";
import { stopRun } from "@/lib/chat-runs";
import { HttpError, json, notFound, readJson, route, str } from "@/lib/http";

export const maxDuration = 300;

/** Stream an answer as newline-delimited JSON events (see ChatEvent). */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const message = str(body.message, "Message", 20000);
  const mode = body.mode === "draft" ? "draft" : "ask";
  const extra = { files: fileIds(body.files), quote: typeof body.quote === "string" ? body.quote : undefined };
  // Check access before opening the stream, so a bad id gets a normal 404.
  if (!(await getChat(ctx.org.id, ctx.user.id, id))) throw new HttpError(404, "Chat not found.");

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // If the browser stops reading (a refresh or a lost connection), keep going so the answer is still saved.
      let open = true;
      const emit = (e: ChatEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          open = false;
        }
      };
      try {
        await streamMessage(ctx.org.id, ctx.user.id, id, message, mode, body.sources === undefined ? null : parseSources(body.sources), emit, parseSpeed(body.speed), extra);
      } catch (err) {
        if (!(err instanceof AiError) && !(err instanceof HttpError)) console.error(err);
        const error = err instanceof AiError || err instanceof HttpError ? err.message : "Something went wrong. Please try again.";
        emit({ type: "error", error });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed by the browser.
        }
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
});

/** Stop the answer being written in this thread. What is written so far is saved. */
export const DELETE = route<{ id: string }>(async (_req, ctx, { id }) => {
  if (!(await getChat(ctx.org.id, ctx.user.id, id))) throw notFound("Chat");
  return json({ stopped: stopRun(id) });
});
