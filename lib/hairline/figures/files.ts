import { hull, open, poly, ringAt, rrect, run } from "../iso";
import { mk, put, solid } from "../stage";
import { answerByPick, card, corners, facingLeft, facingRight, hollow, light, onPlate, parts, plate, scene, slide, writing, type Mount } from "../shapes";

/** Files: an empty archive box, and pages waiting above it. Come near and they drop in, one after the other. */

const W = 66, D = 74, H = 44, WALL = 3, FLOOR = 3;
const PAGE = { w: 50, h: 42, thick: 1.2 };
const PAGE_Y = [17, 37, 57];
const HOVER = [50, 64, 55], FILED = 6, STEP_MS = 90;
const LINES = [20, 36, 30, 34];
const GRIP = { w: 22, h: 8 };

export const files: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, H), ...PAGE_Y.flatMap((y, i) => corners(0, y, H, W, y, HOVER[i] + PAGE.h))]);
  const { P, g, front } = s;
  const outer = rrect(0, 0, W, D, 3), mouth = rrect(WALL, WALL, W - WALL, D - WALL, 2);

  mk("path", { class: "sil", d: poly(hull(ringAt(P, outer, H).concat(ringAt(P, outer, 0)))) }, g);
  hollow(s, g, WALL, WALL, W - WALL, D - WALL, FLOOR, H);

  const within = mk("g", {}, g);
  const pages = PAGE_Y.map((y) => {
    const el = solid(within), at = facingLeft(y, (W - PAGE.w) / 2);
    put(el, plate(P, at, ...card(0, 0, PAGE.w, PAGE.h, 2, 1), PAGE.thick));
    mk("path", { class: "nf lo", d: writing(P, at, 7, PAGE.h - 9, LINES, 8) }, el.g);
    return el;
  });

  // The near walls again, painted over the pages so a page goes down inside the box.
  const rim = run(mouth, front), wall = run(outer, front);
  mk("path", { class: "fo", d: poly([...ringAt(P, rim, H), ...ringAt(P, wall, H).reverse()]) }, g);
  mk("path", { class: "fo", d: poly([...ringAt(P, wall, H), ...ringAt(P, wall, 0).reverse()]) }, g);
  mk("path", { class: "nf sil", d: open([...ringAt(P, wall, H).slice(0, 1), ...ringAt(P, wall, 0), ...ringAt(P, wall, H).slice(-1)]) }, g);
  mk("path", { class: "nf", d: open(ringAt(P, rim, H)) }, g);
  mk("path", { class: "nf sil", d: open(ringAt(P, wall, H)) }, g);
  const grip = facingRight(W, D / 2 + GRIP.w / 2, H - 20);
  mk("path", { class: "nf", d: poly(onPlate(P, grip, rrect(0, 0, GRIP.w, GRIP.h, GRIP.h / 2, 6))) }, g);
  const label = facingLeft(D, W / 2 - 17, 12);
  mk("path", { class: "nf", d: poly(onPlate(P, label, rrect(0, 0, 34, 18, 2))) + writing(P, label, 6, 11.5, [22, 14], 5) }, g);

  // A page is in front of the box until it passes the rim, and inside it from then on.
  const above = mk("g", {}, g), clear = HOVER.map(() => false);
  const go = parts(s, HOVER, (i, z) => {
    slide(s, pages[i].g, 0, 0, z);
    if (clear[i] === z >= H) return;
    clear[i] = z >= H;
    pages.forEach((p, k) => (clear[k] ? above : within).appendChild(p.g));
  });
  const centres = PAGE_Y.map((y, i) => P(W / 2, y, HOVER[i] + PAGE.h / 2));
  const choose = (k: number) => {
    pages.forEach((p, i) => light(p.sil, i === (k < 0 ? 1 : k)));
    go((i) => (k < 0 ? HOVER[i] : FILED), (i) => Math.abs(i - (k < 0 ? 1 : k)) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, centres, [2, 0], choose);
};
