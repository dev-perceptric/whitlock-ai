import { rad, seg } from "../iso";
import { mk, put, solid } from "../stage";
import { answerAcross, card, corners, disc, facingLeft, follow, light, plate, scene, slide, turned, type Mount } from "../shapes";

/** Compare two agreements: a pair of scales that leans toward the side you look at. */

const POST = 78, REACH = 48, CORD = 38, PAN = 17;
const LEAN = 15, REST = 8;
const BEAM = { up: 2.4, thick: 4 };

export const scales: Mount = (stage, svg) => {
  const dip = REACH * Math.sin(rad(LEAN));
  const s = scene(stage, svg, [...corners(-REACH - PAN, -PAN, POST - CORD - dip, REACH + PAN, PAN, POST + dip), ...corners(-22, -22, 0, 22, 22, POST + 8)]);
  const { P, g } = s;
  const pan = (side: number) => {
    const el = mk("g", {}, g), x = side * REACH, z = POST - CORD;
    mk("path", { class: "nf", d: seg(P(x, 0, POST), P(x - PAN + 2, 0, z)) + seg(P(x, 0, POST), P(x, -PAN + 2, z)) }, el);
    const dish = disc(s, el, x, 0, z - 4, z, PAN, 1.6);
    mk("path", { class: "nf", d: seg(P(x, 0, POST), P(x + PAN - 2, 0, z)) + seg(P(x, 0, POST), P(x, PAN - 2, z)) }, el);
    return { el, dish };
  };
  const far = pan(-1);
  disc(s, g, 0, 0, 0, 5, 22, 1.8);
  disc(s, g, 0, 0, 5, 9, 9);
  disc(s, g, 0, 0, 9, POST + 4, 3, 0);
  const beam = solid(g), [ring, inner] = card(-REACH - 2, -BEAM.up, REACH + 2, BEAM.up, 2.4, 1);
  disc(s, g, 0, 0, POST + 3, POST + 8, 4, 0);
  const near = pan(1);
  const lean = follow(s, REST, (deg) => {
    put(beam, plate(P, turned(facingLeft(BEAM.thick / 2), 0, POST, -deg), ring, inner, BEAM.thick));
    [far, near].forEach(({ el, dish }, i) => {
      const side = i ? 1 : -1;
      slide(s, el, side * REACH * (Math.cos(rad(deg)) - 1), 0, -side * REACH * Math.sin(rad(deg)));
      light(dish.sil, side * deg > 0);
    });
  });
  return answerAcross(s, -LEAN, LEAN, REST, lean);
};
