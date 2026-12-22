import { seg } from "../iso";
import { flatDot, mk, place, put, solid } from "../stage";
import { answerByPick, block, card, corners, facingLeft, light, parts, plate, scene, slide, writing, type Mount } from "../shapes";

/** Facts and dates: blank date cards on a ruler. The one you point at stands up, and its neighbours follow. */

const LENGTH = 142, DEPTH = 24, RULER = 7;
const CARD = { w: 17, h: 13, thick: 2 };
const FOOT = 1.8, POSTS = 6, FIRST = 14, PITCH = 23;
const REST = [16, 32, 22, 44, 27, 36], BRIGHT = 3;
const LOW = 14, FALL = [50, 32, 20], STEP_MS = 45;
const TICK = { every: 5.75, short: 4, long: 8 };

export const timeline: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, LENGTH, DEPTH, RULER + FALL[0] + CARD.h));
  const { P, g } = s;
  block(s, g, 0, 0, 0, LENGTH, DEPTH, RULER, 4, 1.4);
  const ticks = Array.from({ length: Math.floor((LENGTH - 2 * FIRST + 6) / TICK.every) + 1 }, (_, i) => {
    const x = FIRST + i * TICK.every, len = i % 4 === 0 ? TICK.long : TICK.short;
    return seg(P(x, DEPTH - 3, RULER), P(x, DEPTH - 3 - len, RULER));
  });
  mk("path", { class: "nf", d: ticks.join("") }, g);

  const y = 9;
  const posts = Array.from({ length: POSTS }, (_, i) => {
    const x = FIRST + i * PITCH, el = mk("g", {}, g);
    const foot = flatDot(el, s.C, FOOT, "sil");
    place(foot, P(x, y, RULER));
    const stem = mk("path", { class: "nf sil" }, el), top = solid(el), at = facingLeft(y + 1, x - CARD.w / 2, RULER);
    put(top, plate(P, at, ...card(0, 0, CARD.w, CARD.h, 2, 1), CARD.thick));
    mk("path", { class: "nf", d: writing(P, at, 4, CARD.h - 4.6, [9, 6], 4) }, top.g);
    return { x, stem, top };
  });
  const go = parts(s, REST, (i, v) => {
    posts[i].stem.setAttribute("d", seg(P(posts[i].x, y, RULER), P(posts[i].x, y, RULER + v)));
    slide(s, posts[i].top.g, 0, 0, v);
  });
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    posts.forEach((p, i) => light(p.top.sil, i === at));
    go((i) => (k < 0 ? REST[i] : (FALL[Math.abs(i - k)] ?? LOW)), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, posts.map((p, i) => P(p.x, y, RULER + REST[i])), [1, 4], choose);
};
