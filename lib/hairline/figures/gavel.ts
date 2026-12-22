import { open, run, type Vec3 } from "../iso";
import { mk, put, solid } from "../stage";
import { answerByNearing, card, corners, disc, follow, hinged, light, onPlate, plate, round, scene, seen, type Mount } from "../shapes";

/** Complaint and deadlines: a gavel. It falls as you come near. */

const LENGTH = 82, HEAD = { r: 14, h: 42 }, BLOCK = { r: 27, h: 9 };
const RAISED = 44, REST = 26, DOWN = 0;
const GRIP = 2.6, BANDS = [9, 33];

export const gavel: Mount = (stage, svg) => {
  const pivot = BLOCK.h + HEAD.h / 2;
  const reach = [DOWN, RAISED].flatMap((deg) => [-HEAD.r, HEAD.r].flatMap((u) => [-1, 1].flatMap((k) => [-1, 1].map((e): Vec3 => hinged(0, 0, pivot, deg)(u, LENGTH + e * HEAD.r, (k * HEAD.h) / 2)))));
  const s = scene(stage, svg, [...corners(-BLOCK.r, LENGTH - BLOCK.r, 0, BLOCK.r, LENGTH + BLOCK.r, BLOCK.h), ...reach, [0, -6, pivot]]);
  const { P, g } = s;
  disc(s, g, 0, LENGTH, 0, 4, BLOCK.r, 1.6);
  disc(s, g, 0, LENGTH, 4, BLOCK.h, BLOCK.r - 6, 1.6);
  const handle = solid(g), head = solid(g), bands = mk("path", { class: "nf" }, g), lid = mk("path", { class: "nf" }, g);
  [handle, head].forEach((part) => light(part.sil, true));
  const [grip, gripIn] = card(-GRIP, -6, GRIP, LENGTH - 4, 2.6, 1), barrel = round(0, LENGTH, HEAD.r), lip = round(0, LENGTH, HEAD.r - 2);
  const fall = follow(s, REST, (deg) => {
    const at = hinged(0, 0, pivot + GRIP, deg), top = hinged(0, 0, pivot, deg), raised = (w: number) => (u: number, v: number, k: number): Vec3 => top(u, v, k + w);
    put(handle, plate(P, at, grip, gripIn, 2 * GRIP));
    put(head, plate(P, raised(HEAD.h / 2), barrel, null, HEAD.h));
    const near = run(barrel, (q) => seen(top, q.nu, q.nv, 0));
    bands.setAttribute("d", BANDS.map((b) => open(onPlate(P, raised(b - HEAD.h / 2), near))).join("") + open(onPlate(P, raised(HEAD.h / 2), near)));
    lid.setAttribute("d", open([...onPlate(P, raised(HEAD.h / 2), lip), onPlate(P, raised(HEAD.h / 2), lip)[0]]));
  });
  return answerByNearing(s, P(0, LENGTH, BLOCK.h), RAISED, DOWN, REST, fall);
};
