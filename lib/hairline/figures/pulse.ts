import { open, type Vec2 } from "../iso";
import { mk } from "../stage";
import { answerAcross, block, card, corners, facingLeft, follow, marks, plateIn, scene, type Mount } from "../shapes";

/** Medical timeline: a heart monitor. The beat runs along the line with the pointer. */

const W = 112, H = 72, THICK = 9, FOOT = 8, EDGE = 7;
const SCREEN = { x0: EDGE, x1: W - EDGE, mid: 36 };
/** One heartbeat: across, then up from the line. */
const BEAT: Vec2[] = [[0, 0], [8, 0], [11, 5], [14, 0], [17, 0], [19, -5], [23, 25], [27, -13], [30, 0], [34, 0], [38, 6], [42, 0], [49, 0]];
const BEATS = 2, STEP = 0.5, GLOW = 15;

const trace: Vec2[] = [];
for (let b = 0; b < BEATS; b++)
  for (let i = 1; i < BEAT.length; i++) {
    const [a, z] = [BEAT[i - 1], BEAT[i]], n = Math.ceil((z[0] - a[0]) / STEP);
    for (let k = 0; k < n; k++) trace.push([SCREEN.x0 + b * 49 + a[0] + ((z[0] - a[0]) * k) / n, SCREEN.mid + a[1] + ((z[1] - a[1]) * k) / n]);
  }

export const pulse: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, -THICK - 8, 0, W, 10, FOOT + H));
  const { P, g } = s, at = facingLeft(0, 0, FOOT);
  block(s, g, W / 2 - 26, -THICK - 8, 0, W / 2 + 26, 10, 3, 4, 1);
  block(s, g, W / 2 - 8, -THICK, 3, W / 2 + 8, -2, FOOT, 1, 0.6);
  plateIn(s, g, at, ...card(0, 0, W, H, 6, 1.6), THICK);
  mk("path", { class: "nf", d: marks(P, at, [card(EDGE - 2, EDGE + 4, W - EDGE + 2, H - EDGE, 3)[0]]) }, g);
  mk("path", { class: "nf lo", d: open(trace.map(([u, v]) => P(...at(u, v, 0)))) }, g);
  const beat = mk("path", { class: "nf hi" }, g);
  const run = follow(s, SCREEN.x0 + 24, (x) => beat.setAttribute("d", open(trace.filter(([u]) => Math.abs(u - x) < GLOW).map(([u, v]) => P(...at(u, v, 0))))));
  return answerAcross(s, SCREEN.x0 + GLOW, SCREEN.x1 - GLOW, SCREEN.x0 + 24, run);
};
