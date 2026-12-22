import { mk } from "../stage";
import { answerByNearing, card, corners, facingLeft, follow, light, marks, outline, plateIn, round, scene, slide, writing, type Mount } from "../shapes";

/** Estoppel certificate: a certificate whose seal is still to be pressed on. */

const W = 116, H = 84, SEAL = { u: 88, v: 25, r: 14, thick: 4 };
const PRESSED = 0, REST = 12, HELD = 34;

export const certificate: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, -3, 0, W, 0, H), ...corners(SEAL.u - SEAL.r, 0, SEAL.v - 28, SEAL.u + SEAL.r, HELD + SEAL.thick, SEAL.v + SEAL.r)]);
  const { P, g } = s, at = facingLeft(0);
  plateIn(s, g, at, ...card(0, 0, W, H, 3, 1.4), 3);
  mk("path", { class: "nf", d: marks(P, at, [card(7, 7, W - 7, H - 7, 2)[0]]) + writing(P, at, 36, H - 20, [44], 8) }, g);
  mk("path", { class: "nf lo", d: writing(P, at, 18, H - 32, [80, 80, 48, 40], 9) }, g);
  mk("path", { class: "nf dash", d: marks(P, at, [round(SEAL.u, SEAL.v, SEAL.r)]) }, g);
  const seal = mk("g", {}, g), face = facingLeft(SEAL.thick, SEAL.u, SEAL.v);
  const tail = (k: number) => outline([[k * 1, -4], [k * 10, -7], [k * 13, -27], [k * 8, -23], [k * 3, -27]], [0.5, 0.5, 0.5, 0.5, 0.5]);
  mk("path", { class: "sil", d: marks(P, facingLeft(1, SEAL.u, SEAL.v), [tail(-1), tail(1)]) }, seal);
  const rose = plateIn(s, seal, face, round(0, 0, SEAL.r), null, SEAL.thick);
  light(rose.sil, true);
  mk("path", { class: "nf", d: marks(P, face, [round(0, 0, SEAL.r - 3), round(0, 0, 5)]) }, rose.g);
  const press = follow(s, REST, (y) => slide(s, seal, 0, y, 0));
  return answerByNearing(s, P(SEAL.u, HELD / 2, SEAL.v), HELD, PRESSED, REST, press);
};
