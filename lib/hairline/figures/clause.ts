import { mk } from "../stage";
import { poly, rrect } from "../iso";
import { answerByPick, block, corners, flat, light, onPlate, parts, scene, slide, writing, type Mount } from "../shapes";

/** Clauses: a contract whose paragraphs lift out, leaving their place dotted on the page. */

const W = 82, D = 112, PAGE = 4, STRIP = 4, MARGIN = 9;
const CLAUSES = [{ y: 21, d: 14 }, { y: 38, d: 20 }, { y: 61, d: 20 }, { y: 84, d: 14 }];
const LIFT = 24, NEAR = 5, REST = [0, 4, 15, 4], BRIGHT = 2, STEP_MS = 50;
const LEAD = 6;

export const clause: Mount = (stage, svg) => {
  const s = scene(stage, svg, corners(0, 0, 0, W, D, PAGE + STRIP + LIFT));
  const { P, g } = s;
  block(s, g, 0, 0, 0, W, D, PAGE, 3, 1.2);
  const top = flat(PAGE);
  mk("path", { class: "nf", d: poly(onPlate(P, top, rrect(MARGIN, 9, MARGIN + 34, 14, 2.4, 4))) }, g);
  mk("path", { class: "nf dash", d: CLAUSES.map((c) => poly(onPlate(P, top, rrect(MARGIN, c.y, W - MARGIN, c.y + c.d, 2.5)))).join("") }, g);
  mk("path", { class: "nf lo", d: writing(P, top, W - MARGIN - 28, D - 7, [28], LEAD) }, g);

  const strips = CLAUSES.map((c) => {
    const el = block(s, g, MARGIN, c.y, PAGE, W - MARGIN, c.y + c.d, PAGE + STRIP, 2.5, 1);
    const lines = c.d > 16 ? [40, 52, 52] : [48, 52];
    mk("path", { class: "nf lo", d: writing(P, flat(PAGE + STRIP), MARGIN + 6, c.y + c.d - 4, lines, LEAD) }, el.g);
    return el;
  });
  const go = parts(s, REST, (i, z) => slide(s, strips[i].g, 0, 0, z));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    strips.forEach((p, i) => light(p.sil, i === at));
    go((i) => (k < 0 ? REST[i] : i === k ? LIFT : Math.abs(i - k) === 1 ? NEAR : 0), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, CLAUSES.map((c) => P(W / 2, c.y + c.d / 2, PAGE + STRIP)), [0, 1, 3], choose);
};
