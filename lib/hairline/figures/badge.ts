import { open, poly, type Vec2, type Vec3 } from "../iso";
import { mk, put, solid } from "../stage";
import { answerAcross, arc, card, facingLeft, follow, light, marks, onPlate, plate, round, scene, turned, writing, type Mount } from "../shapes";

/** Employment agreement: a new starter's badge, swinging on its strap. */

const W = 62, H = 84, STRAP = 40, THICK = 3;
const SWING = 17, REST = 7;

export const badge: Mount = (stage, svg) => {
  const hang = (deg: number) => turned(facingLeft(0), 0, 0, deg);
  const ends = [-SWING, SWING].flatMap((deg) => [-W / 2, W / 2].flatMap((u) => [-STRAP - H, -STRAP].map((v): Vec3 => hang(deg)(u, v, 0))));
  const s = scene(stage, svg, [...ends, [0, 0, 4]]);
  const { P, g } = s;
  const strap = mk("path", { class: "sil" }, g), body = solid(g), slot = mk("path", {}, body.g), clip = mk("path", { class: "sil" }, g);
  const face = mk("path", { class: "nf" }, body.g), lines = mk("path", { class: "nf lo" }, body.g);
  light(body.sil, true);
  const [ring, inner] = card(-W / 2, -STRAP - H, W / 2, -STRAP, 6, 1.6);
  const v0 = -STRAP - 48, shoulders: Vec2[] = [[-14, v0], ...arc(0, v0, 14, 180, 0), [14, v0]];
  const swing = follow(s, REST, (deg) => {
    const at = hang(deg);
    strap.setAttribute("d", poly(([[-9, 2], [9, 2], [2.4, -STRAP + 4], [-2.4, -STRAP + 4]] as Vec2[]).map(([u, v]) => P(...at(u, v, 0)))));
    put(body, plate(P, at, ring, inner, THICK));
    slot.setAttribute("d", marks(P, at, [card(-9, -STRAP - 9, 9, -STRAP - 4, 2.4)[0]]));
    clip.setAttribute("d", marks(P, at, [card(-3.4, -STRAP - 8, 3.4, -STRAP + 6, 2)[0]]));
    face.setAttribute("d", marks(P, at, [round(0, v0 + 22, 7.5)]) + open(shoulders.map(([u, v]) => P(...at(u, v, 0)))) + writing(P, at, -20, v0 - 9, [40], 1));
    lines.setAttribute("d", onPlate(P, at, []).length ? "" : writing(P, at, -14, v0 - 18, [28, 16], 8));
  });
  return answerAcross(s, -SWING, SWING, REST, swing);
};
