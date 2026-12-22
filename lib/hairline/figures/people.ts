import { hull, open, poly, r2, ringAt, rrect, run, seg } from "../iso";
import { mk, place } from "../stage";
import { answerByPick, block, corners, facingLeft, facingRight, light, onPlate, parts, scene, slide, type Mount } from "../shapes";

/** People and organizations: a firm and the people round it. Point at one and it lifts, and its link turns solid. */

const SIZE = 104, BOARD = 5;
const TOWER = { x: 14, y: 14, w: 30, d: 30, h: 46 };
const PEOPLE = [{ x: 84, y: 22 }, { x: 78, y: 78 }, { x: 22, y: 84 }];
const FOOT = 10, NECK = 4, SHOULDER = 21, HEAD = 7, HEAD_Z = 28;
const LIFT = 12, NEAR = 3, REST = [0, 0, 7, 0], BRIGHT = 2, STEP_MS = 50;
const WINDOWS = { cols: 3, rows: 4, w: 4, h: 5, dx: 8, dz: 9 };

export const people: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, SIZE, SIZE, BOARD + TOWER.h));
  const { P, g, front } = s;
  block(s, g, 0, 0, 0, SIZE, SIZE, BOARD, 8, 1.6);
  const hub: [number, number] = [TOWER.x + TOWER.w / 2, TOWER.y + TOWER.d / 2];
  const links = PEOPLE.map((p) => {
    const reach = 1 - FOOT / Math.hypot(p.x - hub[0], p.y - hub[1]);
    return mk("path", { class: "nf dash", d: seg(P(...hub, BOARD), P(hub[0] + (p.x - hub[0]) * reach, hub[1] + (p.y - hub[1]) * reach, BOARD)) }, g);
  });

  const tower = block(s, g, TOWER.x, TOWER.y, BOARD, TOWER.x + TOWER.w, TOWER.y + TOWER.d, BOARD + TOWER.h, 2, 1.2);
  const panes = Array.from({ length: WINDOWS.cols * WINDOWS.rows }, (_, i) => {
    const u = 5 + (i % WINDOWS.cols) * WINDOWS.dx, v = 7 + Math.floor(i / WINDOWS.cols) * WINDOWS.dz;
    return rrect(u, v, u + WINDOWS.w, v + WINDOWS.h, 0.8, 2);
  });
  for (const side of [facingLeft(TOWER.y + TOWER.d, TOWER.x, BOARD), facingRight(TOWER.x + TOWER.w, TOWER.y + TOWER.d, BOARD)])
    mk("path", { class: "nf lo", d: panes.map((r) => poly(onPlate(P, side, r))).join("") }, tower.g);

  const persons = PEOPLE.map((p) => {
    const el = mk("g", {}, g);
    const round = (r: number) => rrect(p.x - r, p.y - r, p.x + r, p.y + r, r, 8);
    const body = mk("path", { class: "sil", d: poly(hull([...ringAt(P, round(FOOT), BOARD), ...ringAt(P, round(FOOT), BOARD + 3), ...ringAt(P, round(NECK), BOARD + SHOULDER)])) }, el);
    mk("path", { class: "nf lo", d: open(ringAt(P, run(round(FOOT - 1), front), BOARD + 4)) }, el);
    const head = mk("circle", { r: r2(HEAD * s.C.S), class: "sil" }, el);
    place(head, P(p.x, p.y, BOARD + HEAD_Z));
    return { el, lines: [body, head] };
  });

  const all = [{ el: tower.g, lines: [tower.sil] }, ...persons];
  // The two at the sides stand behind the one in front.
  g.appendChild(persons[1].el);
  const go = parts(s, REST, (i, v) => slide(s, all[i].el, 0, 0, v));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    all.forEach((one, i) => one.lines.forEach((l) => light(l, i === at)));
    links.forEach((l, i) => { const on = at === i + 1 || at === 0; l.classList.toggle("dash", !on); light(l, on); });
    go((i) => (k < 0 ? REST[i] : i === k ? LIFT : i === 0 ? NEAR : 0), (i) => (i === at ? 0 : STEP_MS));
  };
  choose(-1);
  const centres = [P(...hub, BOARD + TOWER.h / 2), ...PEOPLE.map((p) => P(p.x, p.y, BOARD + SHOULDER))];
  return answerByPick(s, centres, [3, 1, 0], choose);
};
