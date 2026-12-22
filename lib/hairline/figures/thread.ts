import { mk } from "../stage";
import { poly, rrect } from "../iso";
import { answerByPick, corners, cutout, cutoutIn, facingLeft, light, onPlate, outline, parts, putCutout, scene, slide, writing, type Mount } from "../shapes";

/** Threads: a question and its answer, waiting for the first word. The one you point at comes forward, and the dots type. */

const W = 88, H = 46, TAIL = 13, THICK = 6;
const GAP = 34;
const ASK = { x: 20, y: 0, z: 40 }, REPLY = { x: 0, y: GAP, z: 0 };
const NEAR = 10, REST = 3;
const DOTS = [28, 44, 60], DOT = 3.4, HOP = 6, TYPING_MS = 90;
const REST_HOP = [0, HOP, 2];
const LINES = [58, 44];

const bubble = (tail: number) => outline(
  [[0, TAIL], [tail - 8, TAIL], [tail, 0], [tail + 8, TAIL], [W, TAIL], [W, TAIL + H], [0, TAIL + H]],
  [9, 1.5, 1.2, 1.5, 9, 9, 9],
);

export const thread: Mount = (stage, svg) => {
  const box = ({ x, y, z }: typeof ASK) => corners(x, y - THICK, z, x + W, y + NEAR, z + TAIL + H + 3);
  const s = scene(stage, svg, [...box(ASK), ...box(REPLY)]);
  const { P, g } = s;

  const [ask, reply] = [ASK, REPLY].map(({ x, y, z }, i) => {
    const el = cutoutIn(g), at = facingLeft(y, x, z);
    putCutout(el, cutout(P, at, bubble(i ? 20 : W - 20), THICK));
    return { ...el, at };
  });
  mk("path", { class: "nf", d: writing(P, ask.at, 14, TAIL + H * 0.62, LINES, 13) }, ask.g);
  const dots = DOTS.map((u) => mk("path", { class: "dot", d: poly(onPlate(P, reply.at, rrect(u - DOT, TAIL + H / 2 - DOT - HOP / 2, u + DOT, TAIL + H / 2 + DOT - HOP / 2, DOT, 6))) }, reply.g));

  const bubbles = [ask, reply];
  const go = parts(s, [0, REST, ...REST_HOP], (i, v) => {
    if (i < bubbles.length) slide(s, bubbles[i].g, 0, v, v / 4);
    else slide(s, dots[i - bubbles.length], 0, 0, v);
  });
  const choose = (k: number) => {
    const typing = k === 1;
    bubbles.forEach((b, i) => [b.edge, b.face].forEach((line) => light(line, i === (k === 0 ? 0 : 1))));
    go((i) => (i < bubbles.length ? (k < 0 ? [0, REST][i] : i === k ? NEAR : 0) : k < 0 ? REST_HOP[i - 2] : typing ? HOP : 0), (i) => Math.max(0, i - 2) * TYPING_MS);
  };
  choose(-1);
  const centres = bubbles.map((b) => P(...b.at(W / 2, TAIL + H / 2, 0)));
  return answerByPick(s, centres, [0, 1], choose);
};
