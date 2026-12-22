import { r2, rad, seg } from "../iso";
import { mk, place } from "../stage";
import { answerByPick, block, card, corners, disc, flat, light, marks, parts, scene, type Mount } from "../shapes";

/** Change of control: a row of levers. The one you point at is thrown the other way. */

const LEVERS = 4, FIRST = 17, PITCH = 26, W = 2 * FIRST + (LEVERS - 1) * PITCH, D = 58, H = 12;
const ARM = 34, BALL = 5.4, THROW = 34, STEP_MS = 40;
const REST = [-THROW, THROW, -THROW, -THROW], BRIGHT = 1;

export const switches: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, W, D, H + ARM + BALL));
  const { P, g } = s, mid = D / 2;
  block(s, g, 0, 0, 0, W, D, H, 6, 1.6);
  const levers = REST.map((_, i) => {
    const x = FIRST + i * PITCH, el = mk("g", {}, g);
    mk("path", { class: "nf", d: marks(P, flat(H), [card(x - 4, 9, x + 4, D - 9, 4)[0]]) }, el);
    disc(s, el, x, mid, H, H + 4, 6);
    const arms = [-1.3, 1.3].map(() => mk("path", { class: "nf sil" }, el));
    const ball = mk("circle", { r: r2(BALL * s.C.S), class: "sil" }, el);
    return { x, arms, ball };
  });
  const tip = (x: number, deg: number): [number, number, number] => [x, mid + ARM * Math.sin(rad(deg)), H + 3 + ARM * Math.cos(rad(deg))];
  const go = parts(s, REST, (i, deg) => {
    const { x, arms, ball } = levers[i];
    arms.forEach((a, k) => { const u = k ? 1.3 : -1.3, t = tip(x, deg); a.setAttribute("d", seg(P(x + u, mid, H + 4), P(t[0] + u, t[1], t[2]))); });
    place(ball, P(...tip(x, deg)));
  });
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    levers.forEach((l, i) => [...l.arms, l.ball].forEach((line) => light(line, i === at)));
    go((i) => (k < 0 ? REST[i] : i === k ? -REST[i] : REST[i]), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, levers.map((l) => P(l.x, mid, H + ARM / 2)), [0, 2, 3], choose);
};
