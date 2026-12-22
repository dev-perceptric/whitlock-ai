import { mk } from "../stage";
import { answer, block, corners, disc, flat, light, marks, nearest, parts, round, scene, slide, writing, type Mount } from "../shapes";

/** Due diligence: a glass passing over the files, and a pin standing up at each issue it finds. */

const W = 104, D = 84, PAGE = 4, HOVER = 15, GLASS = 17, RIM = 3.4, HANDLE = 34;
const SPOTS = [{ x: 28, y: 26 }, { x: 68, y: 30 }, { x: 40, y: 62 }], REST = 1;
const PIN = 12;

export const lens: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, PAGE), ...SPOTS.flatMap((p) => corners(p.x - GLASS, p.y - GLASS, HOVER, p.x + GLASS + HANDLE, p.y + GLASS, HOVER + 4))]);
  const { P, g } = s;
  block(s, g, 0, 0, 0, W, D, PAGE, 3, 1.2);
  mk("path", { class: "nf lo", d: writing(P, flat(PAGE), 10, D - 8, [70, 84, 84, 60, 84, 84, 76, 84, 40], 8.6) }, g);
  const pins = SPOTS.map((p) => disc(s, g, p.x, p.y, PAGE, PAGE + 3, 4.6));
  const glass = mk("g", {}, g), z = HOVER;
  block(s, glass, GLASS - 1, -3.2, z, GLASS + HANDLE, 3.2, z + 5, 3, 1);
  const rim = disc(s, glass, 0, 0, z, z + 4, GLASS, 0);
  light(rim.sil, true);
  mk("path", { d: marks(P, flat(z + 4), [round(0, 0, GLASS - RIM)]) }, glass);
  mk("path", { class: "nf", d: marks(P, flat(z + 4), [round(0, 0, 6)]) + writing(P, flat(z + 4), -9, 10, [18], 1) + writing(P, flat(z + 4), -9, -10, [18], 1) }, glass);
  const at = { ...SPOTS[REST] };
  const go = parts(s, [at.x, at.y, ...SPOTS.map(() => 0)], (i, v) => {
    if (i === 0) at.x = v;
    else if (i === 1) at.y = v;
    if (i < 2) slide(s, glass, at.x, at.y, 0);
    else slide(s, pins[i - 2].g, 0, 0, v);
  });
  const choose = (k: number) => go((i) => (i === 0 ? SPOTS[k].x : i === 1 ? SPOTS[k].y : i - 2 < k && k !== REST ? PIN / 2 : 0));
  const stops = SPOTS.map((p) => P(p.x, p.y, HOVER));
  return answer(s, [stops[0], stops[2], null], (p) => choose(nearest(stops, p)), () => choose(REST));
};
