import { poly, rrect, type Vec2 } from "../iso";
import { mk, put, solid } from "../stage";
import { answer, block, card, corners, facingLeft, flat, light, nearest, onPlate, parts, plate, scene, slide, type Mount } from "../shapes";

/** Saved prompts: the ask box, with a cursor that types as you move along it. At the end, the send key goes down. */

const W = 148, D = 50, BAR = 9;
const WORDS = [{ x: 12, w: 20 }, { x: 36, w: 13 }, { x: 53, w: 26 }, { x: 83, w: 16 }];
const WORD_Y = 21, WORD_D = 9, WORD_H = 4;
const KEY = { x: 114, y: 13, size: 24, up: 7, down: 2 };
const CARET = { h: 24, w: 2.6, gap: 3.4 };
const START = 9, REST = 2, STEP_MS = 45;

const stopAt = (n: number) => (n === 0 ? START : WORDS[n - 1].x + WORDS[n - 1].w + CARET.gap);

export const prompt: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, W, D, BAR + CARET.h));
  const { P, g } = s;
  block(s, g, 0, 0, 0, W, D, BAR, 12, 1.8);
  mk("path", { class: "nf dash", d: WORDS.map((w) => poly(onPlate(P, flat(BAR), rrect(w.x, WORD_Y, w.x + w.w, WORD_Y + WORD_D, 4, 5)))).join("") }, g);

  // Each word is painted before the cursor that has passed it.
  const words = WORDS.map((w) => block(s, g, w.x, WORD_Y, BAR, w.x + w.w, WORD_Y + WORD_D, BAR + WORD_H, 4, 1));
  const caret = solid(g);
  put(caret, plate(P, facingLeft(WORD_Y + WORD_D / 2, 0, BAR), ...card(-CARET.w / 2, 0, CARET.w / 2, CARET.h, 1.2, 0.8), 6));
  mk("path", { class: "nf lo", d: poly(onPlate(P, flat(BAR), rrect(KEY.x - 1.5, KEY.y - 1.5, KEY.x + KEY.size + 1.5, KEY.y + KEY.size + 1.5, 13, 8))) }, g);
  const key = block(s, g, KEY.x, KEY.y, BAR, KEY.x + KEY.size, KEY.y + KEY.size, BAR + KEY.up, 11.5, 1.6);

  const typed = (n: number) => (i: number) => (i < WORDS.length ? (i < n ? 1 : 0) : i === WORDS.length ? stopAt(Math.min(n, WORDS.length)) : n > WORDS.length ? KEY.down - KEY.up : 0);
  const all = [...WORDS, null, null].map((_, i) => typed(REST)(i));
  const go = parts(s, all, (i, v) => {
    if (i < WORDS.length) { slide(s, words[i].g, 0, 0, (v - 1) * WORD_H); words[i].g.setAttribute("visibility", v > 0.02 ? "visible" : "hidden"); }
    else if (i === WORDS.length) slide(s, caret.g, v, 0, 0);
    else slide(s, key.g, 0, 0, v);
  });
  const stops: Vec2[] = [...WORDS.map((_, n) => P(stopAt(n), WORD_Y, BAR)), P(stopAt(WORDS.length), WORD_Y, BAR), P(KEY.x + KEY.size / 2, KEY.y + KEY.size / 2, BAR + KEY.up)];
  const choose = (n: number) => {
    light(caret.sil, n <= WORDS.length);
    light(key.sil, n > WORDS.length);
    go(typed(n), (i) => (i < WORDS.length ? i * STEP_MS : 0));
  };
  choose(REST);
  return answer(s, [stops[0], stops[3], stops[5], null], (p) => choose(nearest(stops, p)), () => choose(REST));
};
