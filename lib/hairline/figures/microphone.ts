import { open, ringAt, run } from "../iso";
import { mk } from "../stage";
import { answerAcross, block, corners, disc, follow, light, round, scene, slide, type Mount } from "../shapes";

/** Deposition outline: a witness microphone, and the questions rising in front of it as you pass. */

const W = 104, D = 62, BASE = 7, MIC = { x: 52, y: 20, stem: 46, r: 11, h: 30 };
const BARS = 7, BAR = 8, PITCH = 13.6, FIRST = 7, LOW = 3, HIGH = 22, SPREAD = 24;

export const microphone: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, BASE), ...corners(MIC.x - MIC.r, MIC.y - MIC.r, 0, MIC.x + MIC.r, MIC.y + MIC.r, BASE + MIC.stem + MIC.h)]);
  const { P, g, front } = s;
  block(s, g, 0, 0, 0, W, D, BASE, 6, 1.6);
  disc(s, g, MIC.x, MIC.y, BASE, BASE + 4, 14, 1.4);
  disc(s, g, MIC.x, MIC.y, BASE + 4, BASE + MIC.stem, 2.2, 0);
  const z = BASE + MIC.stem, ring = round(MIC.x, MIC.y, MIC.r);
  const cage = disc(s, g, MIC.x, MIC.y, z, z + MIC.h, MIC.r, 2.4);
  light(cage.sil, true);
  mk("path", { class: "nf", d: [8, 11].map((h) => open(ringAt(P, run(ring, front), z + h))).join("") }, g);
  mk("path", { class: "nf lo", d: [15, 19, 23, 27].map((h) => open(ringAt(P, run(ring, front), z + h))).join("") }, g);
  // Each bar slides out of a slot, so only its top moves and its foot stays drawn.
  const xs = Array.from({ length: BARS }, (_, i) => FIRST + i * PITCH);
  const feet = xs.map((x) => { const el = mk("g", {}, g); return { x, post: mk("path", { class: "sil" }, el), top: block(s, el, x, 42, BASE, x + BAR, 42 + BAR, BASE + LOW, 1.5, 0.8) }; });
  const wave = follow(s, 38, (at) => feet.forEach(({ x, post, top }, i) => {
    const h = (HIGH - LOW) * Math.max(0, 1 - Math.abs(x + BAR / 2 - at) / SPREAD) * (i % 2 ? 1 : 0.7);
    const [a, b, c] = [P(x + 0.4, 42 + BAR - 0.4, BASE), P(x + BAR - 0.4, 42 + BAR - 0.4, BASE), P(x + BAR - 0.4, 42.4, BASE)], up = P(0, 0, h)[1] - P(0, 0, 0)[1];
    post.setAttribute("d", h > 0.2 ? open([[a[0], a[1] + up], a, b, c, [c[0], c[1] + up]]) : "");
    slide(s, top.g, 0, 0, h);
  }));
  return answerAcross(s, 10, W - 10, 38, wave);
};
