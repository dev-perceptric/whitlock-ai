import { type Vec2 } from "../iso";
import { mk, put, solid } from "../stage";
import { answerByNearing, arc, block, card, corners, facingLeft, facingRight, follow, hinged, light, loop, marks, plate, plateIn, recess, scene, turned, type Mount } from "../shapes";

/** Connect your email: an empty mailbox. Come near and it opens, and the flag goes up. */

const W = 40, D = 76, WALL = 19, POST = 46, DEPTH = 40;
const SHUT = 0, REST = 0.4, OPEN = 1;
const DOOR_SHUT = 90, DOOR_OPEN = -14, FLAG_UP = 90;

/** The end of the box, its corners low and its top a half circle; `inset` is how far inside the edge. */
const end = (inset: number) => loop([[inset, inset], [W - inset, inset], ...arc(W / 2, WALL, W / 2 - inset, 0, 180, 22)] as Vec2[]);

export const mailbox: Mount = (stage, svg) => {
  const s = scene(stage, svg, [...corners(0, 0, POST, W, D, POST + WALL + W / 2), ...corners(W / 2 - 14, D / 2 - 14, 0, W / 2 + 14, D / 2 + 14, 4), [0, D + 38, POST - 8], [W + 3, 24, POST + WALL + 34]]);
  const { P, g } = s;
  block(s, g, W / 2 - 14, D / 2 - 14, 0, W / 2 + 14, D / 2 + 14, 4, 3, 1);
  block(s, g, W / 2 - 4.5, D / 2 - 4.5, 4, W / 2 + 4.5, D / 2 + 4.5, POST, 1, 0.8);
  const face = facingLeft(D, 0, POST);
  plateIn(s, g, face, end(0), null, D);
  mk("path", { d: marks(P, face, [end(0)]), class: "sil" }, g);
  recess(s, g, face, end(2.6), DEPTH);

  const flag = solid(g), side = facingRight(W + 1.6, D - 34, POST + WALL - 4);
  const staff = loop([[-2, -2], [2, -2], [2, 20], [13, 20], [13, 30], [-2, 30]] as Vec2[]);
  const pin = mk("path", { class: "sil", d: marks(P, side, [card(-3, -3, 3, 3, 3)[0]]) }, g);
  const door = solid(g), pull = mk("path", { class: "nf" }, door.g);
  light(door.sil, true);
  const open = follow(s, REST * 100, (v) => {
    const k = v / 100, at = hinged(0, D + 1, POST, DOOR_SHUT + (DOOR_OPEN - DOOR_SHUT) * k), up = turned(side, 0, 0, FLAG_UP * (1 - k));
    flag.sil.setAttribute("d", marks(P, up, [staff]));
    put(door, plate(P, at, end(0), null, 2));
    pull.setAttribute("d", marks(P, at, [end(3.4)], k > 0.45 ? 0 : -2));
  });
  return answerByNearing(s, P(W / 2, D, POST + WALL), SHUT * 100, OPEN * 100, REST * 100, open);
};
