import { rad, seg, type Vec3 } from "../iso";
import { mk, put, solid } from "../stage";
import { answerByNearing, block, card, corners, disc, facingLeft, follow, light, marks, plate, recess, round, scene, turned, type Mount, type Place } from "../shapes";

/** Vaults: a safe with nothing in it yet. Come near and the door swings wide. */

const W = 84, D = 66, H = 84, FEET = 5, EDGE = 9, DEPTH = 34;
const DOOR = { w: W - 2 * EDGE, h: H - 2 * EDGE, thick: 6 };
const SHUT = 0, REST = 13, OPEN = 104;
/** Past this angle the viewer sees the inside of the door. */
const INSIDE_SHOWS = 45;
const DIAL = { r: 11, spokes: 3 };

/** The door at `deg` open, hinged down its left edge. */
const doorAt = (deg: number): Place => {
  const c = Math.cos(rad(deg)), s = Math.sin(rad(deg));
  return (u, v, w) => [EDGE + u * c - w * s, D + 1 + u * s + w * c, FEET + EDGE + v];
};

export const vaults: Mount = (stage, svg) => {
  const swing = [REST, 70, OPEN].flatMap((deg) => [0, DOOR.h].map((v): Vec3 => doorAt(deg)(DOOR.w, v, DOOR.thick)));
  const s = scene(stage, svg, [...corners(0, 0, 0, W, D, FEET + H), ...swing]);
  const { P, g } = s;
  for (const [x, y] of [[W - 12, 12], [12, D - 12], [W - 12, D - 12]]) disc(s, g, x, y, 0, FEET, 6, 0);
  block(s, g, 0, 0, FEET, W, D, FEET + H, 5, 1.8);
  const face = facingLeft(D, EDGE, FEET + EDGE);
  recess(s, g, face, card(0, 0, DOOR.w, DOOR.h, 3)[0], DEPTH);
  mk("path", { class: "nf", d: seg(P(...face(DOOR.w, DOOR.h / 2, 0)), P(...face(1, DOOR.h / 2, 0))) }, g);

  const door = solid(g), panel = mk("path", { class: "nf lo" }, door.g), dial = mk("path", {}, door.g), spokes = mk("path", { class: "nf" }, door.g);
  light(door.sil, true);
  const [ring, inner] = card(0, 0, DOOR.w, DOOR.h, 3, 1.6);
  const open = follow(s, REST, (deg) => {
    const at = doorAt(deg), out: Place = (u, v, w) => at(u, v, w + DOOR.thick), inside = deg > INSIDE_SHOWS, wheel = turned(out, DOOR.w / 2, DOOR.h / 2, deg * 3);
    put(door, plate(P, out, ring, inner, DOOR.thick));
    panel.setAttribute("d", marks(P, inside ? at : out, [card(6, 6, DOOR.w - 6, DOOR.h - 6, 2)[0]]));
    dial.setAttribute("d", inside ? "" : marks(P, wheel, [round(0, 0, DIAL.r)]));
    spokes.setAttribute("d", inside ? "" : marks(P, wheel, [round(0, 0, 3)]) + Array.from({ length: DIAL.spokes }, (_, i) => { const a = rad((i * 360) / DIAL.spokes + 90), [c, k] = [Math.cos(a), Math.sin(a)]; return seg(P(...wheel(3 * c, 3 * k, 0)), P(...wheel((DIAL.r + 5) * c, (DIAL.r + 5) * k, 0))); }).join(""));
  });
  return answerByNearing(s, P(W / 2, D, FEET + H / 2), SHUT, OPEN, REST, open);
};
