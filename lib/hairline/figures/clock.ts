import { poly, rad, seg } from "../iso";
import { mk } from "../stage";
import { answerAcross, block, card, corners, facingLeft, follow, light, marks, onPlate, plateIn, round, scene, turned, type Mount } from "../shapes";

/** Chronology: a desk clock. Move across it and the hours run on. */

const R = 42, THICK = 12, LIFT = 7, MID = LIFT + R;
const TICKS = 12, MINUTES_PER_TURN = 720, REST = 610, EARLY = 480, LATE = 900;

export const clock: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(-R, -THICK - 4, 0, R, 6, MID + R));
  const { P, g } = s, face = facingLeft(0, 0, MID);
  block(s, g, -30, -THICK - 4, 0, 30, 6, 9, 4, 1.4);
  const body = plateIn(s, g, face, round(0, 0, R), null, THICK);
  light(body.sil, true);
  mk("path", { d: marks(P, face, [round(0, 0, R)]) }, g);
  mk("path", { class: "nf lo", d: marks(P, face, [round(0, 0, R - 4)]) }, g);
  const ticks = Array.from({ length: TICKS }, (_, i) => {
    const a = rad((i * 360) / TICKS), long = i % 3 === 0 ? 8 : 4;
    return seg(P(...face((R - 8) * Math.sin(a), (R - 8) * Math.cos(a), 0)), P(...face((R - 8 - long) * Math.sin(a), (R - 8 - long) * Math.cos(a), 0)));
  });
  mk("path", { class: "nf", d: ticks.join("") }, g);
  const hour = mk("path", { class: "sil" }, g), minute = mk("path", { class: "sil" }, g);
  mk("path", { class: "sil", d: marks(P, face, [round(0, 0, 2.8)]) }, g);
  const hand = (len: number, half: number) => card(-half, -5, half, len, half)[0];
  const run = follow(s, REST, (t) => {
    hour.setAttribute("d", poly(onPlate(P, turned(face, 0, 0, (-t * 360) / MINUTES_PER_TURN), hand(17, 1.8))));
    minute.setAttribute("d", poly(onPlate(P, turned(face, 0, 0, (-t * 360) / 60), hand(27, 1.3))));
  });
  return answerAcross(s, EARLY, LATE, REST, run);
};
