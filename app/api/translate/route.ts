import { aiMode } from "@/lib/ai";
import { BAD_REQUEST, HttpError, json, readJson, route, str } from "@/lib/http";
import { isLanguage, LANGUAGES } from "@/lib/languages";
import { translatePassage } from "@/lib/translate";

const MAX_TEXT = 20_000;

/** Translate a short passage: a quote from a source, or a message in a thread. */
export const POST = route(async (req) => {
  const body = await readJson(req);
  const text = str(body.text, "text", MAX_TEXT);
  if (!isLanguage(body.to)) throw new HttpError(BAD_REQUEST, `Pick a language: ${Object.values(LANGUAGES).join(", ")}.`);
  return json({ text: await translatePassage(text, body.to), language: LANGUAGES[body.to], demo: aiMode() === "demo" });
});
