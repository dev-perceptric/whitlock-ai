import { poly, rrect, seg } from "../iso";
import { mk } from "../stage";
import { answerByPick, block, corners, facingLeft, flat, light, onPlate, parts, scene, slide, type Mount } from "../shapes";

/** Playbooks: a shelf of bound volumes with one place still open. The volume you point at slides out. */

const VOLUMES = [{ w: 17, h: 66 }, { w: 13, h: 58 }, { w: 20, h: 70 }, null, { w: 15, h: 62 }, { w: 18, h: 68 }];
const SPACE = 17, GAP = 1.6, PAD = 6;
const D = 46, SHELF = 5, TALLEST = 70;
const OUT = 22, NEAR = 5, REST = [0, 0, 12, 0, 0], BRIGHT = 2, STEP_MS = 45;
const BANDS = [9, 13, 47, 51];

export const playbook: Mount = (stage, svg) => {
  const lefts = VOLUMES.map((_, i) => PAD + VOLUMES.slice(0, i).reduce((x, v) => x + (v?.w ?? SPACE) + GAP, 0));
  const width = lefts[lefts.length - 1] + VOLUMES[VOLUMES.length - 1]!.w + PAD;
  const s = scene(stage, svg, corners(0, 0, 0, width, D + OUT, SHELF + TALLEST));
  const { P, g } = s;
  block(s, g, 0, -4, 0, width, D + 8, SHELF, 3, 1.4);
  const space = lefts[VOLUMES.indexOf(null)];
  mk("path", { class: "nf dash", d: poly(onPlate(P, flat(SHELF), rrect(space + 1, 1, space + SPACE - 1, D - 1, 2))) }, g);

  const books = VOLUMES.flatMap((v, i) => {
    if (!v) return [];
    const x = lefts[i], el = block(s, g, x, 0, SHELF, x + v.w, D, SHELF + v.h, 2.4, 1.1), spine = facingLeft(D, x, SHELF);
    mk("path", { class: "nf lo", d: BANDS.map((z) => seg(P(...spine(1.6, z, 0)), P(...spine(v.w - 1.6, z, 0)))).join("") }, el.g);
    mk("path", { class: "nf", d: poly(onPlate(P, spine, rrect(3.4, 25, v.w - 3.4, 38, 1.4))) }, el.g);
    return [{ el, centre: P(...spine(v.w / 2, v.h / 2, 0)) }];
  });
  const go = parts(s, REST, (i, v) => slide(s, books[i].el.g, 0, v, 0));
  const choose = (k: number) => {
    const at = k < 0 ? BRIGHT : k;
    books.forEach((b, i) => light(b.el.sil, i === at));
    go((i) => (k < 0 ? REST[i] : i === k ? OUT : Math.abs(i - k) === 1 ? NEAR : 0), (i) => Math.abs(i - at) * STEP_MS);
  };
  choose(-1);
  return answerByPick(s, books.map((b) => b.centre), [0, 3], choose);
};
