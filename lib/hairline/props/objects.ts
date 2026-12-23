import { lerp, type Vec2, type Vec3 } from "../iso";
import {
  at, ball, band, box, chain, curve, during, lean, limb, line, mix, onBench, part, shift, sized, spun, strokes, turn, wrap,
  type Move, type Prop,
} from "./kit";

/** One object for each person in the homepage photos, doing its job on their bench. One part of each is pink. */

const WAVE = 2.2;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** How far step `i` of `n` has got, with each step starting before the last one ends. */
const step = (act: number, i: number, n: number) => during(act, i / (n + 1.5), (i + 2.5) / (n + 1.5));
/** The corners of a flat sheet standing up and facing the viewer. */
const corners = (x0: number, z0: number, x1: number, z1: number, y = 0): Vec3[] => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
const sheet = (m: Move, x0: number, z0: number, x1: number, z1: number, y = 0) => wrap(m, corners(x0, z0, x1, z1, y));

/* ---------- Holmes: a contract is checked line by line, and one line is rewritten ---------- */

const CLAUSES = 6, WRONG = 3;

export const contract: Prop = (svg) => {
  const m = chain(turn(-0.16), onBench(38, 0)), rowZ = (i: number) => 50 - i * 8.2;
  part(svg, "paper").set(sheet(m, -23, 0, 23, 64));
  const strip = part(svg, "tape");
  strokes(svg)(line(m, [[-10, 0, 58], [10, 0, 58]]));
  strokes(svg, "p-ghost")(...range(CLAUSES).map((i) => line(m, [[-10, 0, rowZ(i)], [i % 3 === 2 ? 10 : 18, 0, rowZ(i)]])));
  const read = strokes(svg), marks = strokes(svg, "p-bold");
  return ({ act }) => {
    read(...range(CLAUSES).map((i) => {
      const t = step(act, i, CLAUSES), end = i % 3 === 2 ? 10 : 18;
      return t > 0 ? line(m, [[-10, 0, rowZ(i)], [lerp(-10, end, t), 0, rowZ(i)]]) : "";
    }));
    marks(...range(CLAUSES).map((i) => {
      const z = rowZ(i);
      if (step(act, i, CLAUSES) < 0.6) return "";
      return i === WRONG
        ? line(m, [[-19, 0, z + 2.2], [-14.6, 0, z - 2.2]]) + line(m, [[-19, 0, z - 2.2], [-14.6, 0, z + 2.2]])
        : line(m, [[-19.4, 0, z], [-17.4, 0, z - 2.4], [-13.8, 0, z + 2.8]]);
    }));
    const t = during(act, 0.6, 0.85);
    strip.show(t > 0.01);
    strip.set(sheet(m, -21.5, rowZ(WRONG) - 3.6, lerp(-21, 21.5, t), rowZ(WRONG) + 3.6, 0.1));
  };
};

/* ---------- Darrow: a glass moves along the file, stops at the gap, and the missing page drops in ---------- */

const PAGES = 5, GAP = 3;

export const gap: Prop = (svg) => {
  const slot = (i: number) => chain(turn(-0.5), onBench(-46 + i * 23, -3));
  const tall = (i: number) => 38 + ((i * 3) % 5);
  range(PAGES).filter((i) => i !== GAP).forEach((i) => {
    part(svg, "paper").set(box(slot(i), [-11, -1.6, 0], [11, 1.6, tall(i)]));
    strokes(svg, "p-soft")(...range(4).map((k) => line(slot(i), [[-7, 1.6, tall(i) - 8 - k * 6], [k % 2 ? 3 : 7, 1.6, tall(i) - 8 - k * 6]])));
  });
  const hole = strokes(svg, "p-dash"), found = part(svg, "tape"), words = strokes(svg), rim = part(svg, "glass"), handle = part(svg, "ink");
  const edge = corners(-11, 0, 11, tall(GAP), 0);
  hole(line(slot(GAP), [...edge, edge[0]]));
  return ({ act, time }) => {
    const drop = during(act, 0.62, 0.92), z = (1 - drop) * 22, spot = chain(shift(0, 0, z), slot(GAP));
    found.show(drop > 0.02);
    found.set(box(spot, [-11, -1.6, 0], [11, 1.6, tall(GAP)]));
    words(drop > 0.02 ? range(4).map((k) => line(spot, [[-7, 1.6, tall(GAP) - 8 - k * 6], [k % 2 ? 3 : 7, 1.6, tall(GAP) - 8 - k * 6]])).join("") : "");
    const over = during(act, 0, 0.55), back = during(act, 0.6, 1);
    const x = lerp(-62, -46 + GAP * 23, over) + 26 * back, up = 22 + 4 * Math.sin(over * 9) + (act >= 1 ? Math.sin(time * WAVE) : 0);
    const c: Vec3 = [x, 13, 34 + up - 6 * back];
    const [cx, cy] = at(c), r = 14;
    rim.set([range(30).map((i): Vec2 => [cx + r * Math.cos((i / 30) * Math.PI * 2), cy + r * Math.sin((i / 30) * Math.PI * 2)])]);
    handle.set(limb((p) => p, [[c[0] + 8, 13, c[2] - 8.5], [c[0] + 18, 13, c[2] - 20]], [1.6, 2.6]));
  };
};

/* ---------- Brandeis: a tower of books presses into one ---------- */

const BOOKS = 8, LOOSE = 7.4;

export const books: Prop = (svg) => {
  const code = part(svg, "tape"), codeLines = strokes(svg), tower = range(BOOKS).map(() => ({ block: part(svg, "paper"), lines: strokes(svg, "p-soft") }));
  const place = chain(turn(-0.42), onBench(42, 0));
  return ({ act }) => {
    const lid = 7 + 15 * act;
    code.set(box(place, [-17, -11, 0], [17, 11, lid]));
    codeLines(
      line(place, [[-17, 11, 2.5], [17, 11, 2.5]]), line(place, [[-17, 11, lid - 2.5], [17, 11, lid - 2.5]]),
      line(place, [[-17, 11, lid], [17, 11, lid], [17, -11, lid]]), line(place, [[17, 11, 0], [17, 11, lid]]),
    );
    let z = lid;
    tower.forEach(({ block, lines }, i) => {
      const left = 1 - step(act, i, BOOKS), thick = LOOSE * left, w = 15 - (i % 3);
      const b = chain(turn(((i * 37) % 11) * 0.09 - 0.45), shift(((i * 5) % 7) - 3, 0, z), place);
      block.show(left > 0.03);
      block.set(box(b, [-w, -10, 0], [w, 10, thick]));
      lines(left > 0.25 ? line(b, [[-w, 10, thick], [w, 10, thick], [w, -10, thick]]) + line(b, [[w, 10, 0], [w, 10, thick]]) + line(b, [[-w + 3, 10, thick * 0.5], [w - 3, 10, thick * 0.5]]) : "");
      z += thick;
    });
  };
};

/* ---------- Lincoln: papers come up out of his hat ---------- */

const FAN = [{ x: -9, tip: -0.4 }, { x: 9, tip: 0.4 }, { x: 0, tip: 0 }];
const BRIM = 34, MOUTH = 14.5;

export const hat: Prop = (svg) => {
  const m = onBench(40, 0);
  part(svg, "ink").set(spun(m, [[14.4, 0], [13.2, 12], [13.2, 22], [14.5, BRIM - 1]]));
  strokes(svg, "p-on-ink")(band(m, 13.4, 26, 8, 172), band(m, 13.7, 29, 8, 172));
  part(svg, "ink").set(spun(m, [[22, BRIM - 1], [22.5, BRIM]]));
  strokes(svg, "p-on-ink")(band(m, MOUTH, BRIM, 180, 360));
  const papers = FAN.map((_, i) => ({ page: part(svg, i === FAN.length - 1 ? "tape" : "paper"), text: strokes(svg) }));
  // The near half of the brim goes on last, so the papers come out of the hat and never in front of it.
  const arc = (r: number) => range(25).map((i): Vec2 => at(m([r * Math.cos((i / 24) * Math.PI), r * Math.sin((i / 24) * Math.PI), BRIM])));
  part(svg, "ink").set([[...arc(22.5), ...arc(MOUTH).reverse()]]);
  strokes(svg, "p-on-ink")(band(m, MOUTH, BRIM, 0, 180));
  return ({ act, time }) => {
    const bob = act * Math.sin(time * WAVE);
    papers.forEach(({ page, text }, i) => {
      const last = i === FAN.length - 1, out = during(act, i * 0.18, 0.55 + i * 0.2), f = FAN[i];
      const spot = chain(lean(f.tip * out), shift(f.x * out * 0.7, last ? 3 : -2, BRIM + lerp(-26, last ? 1 : -4, out) + bob * (last ? 1 : 0.5)), m);
      // At rest one corner shows, so you can see there is something in the hat.
      const from = lerp(20, 0, out);
      page.show(out > 0.01 || last);
      page.set(sheet(spot, -9.5, out > 0 ? from : 20, 9.5, 31));
      text(out > 0.3 ? [26, 21, 16, 11].map((z, k) => (z > from ? line(spot, [[-6, 0.1, z], [k % 2 ? 2 : 6, 0.1, z]]) : "")).join("") : "");
    });
  };
};

/* ---------- Langston: a petition comes off its roll while the pen writes it ---------- */

const LINES = 8;

export const petition: Prop = (svg) => {
  const m = chain(turn(0.14), onBench(-38, 0));
  const page = part(svg, "tape"), writing = strokes(svg), roll = part(svg, "tape"), curl = strokes(svg, "p-soft"), vane = part(svg, "paper"), quill = strokes(svg);
  roll.set(limb(m, [[-22, 3, 4], [22, 3, 4]], [4, 4]));
  curl(curve(m, (t) => [22 + 2.2 * (1 - t * 0.6) * Math.cos(t * 10), 3, 4 + 2.2 * (1 - t * 0.6) * Math.sin(t * 10)], 14));
  return ({ act, time }) => {
    const top = lerp(14, 65, during(act, 0, 0.55));
    page.set(sheet(m, -20, 4, 20, top));
    const ink = during(act, 0.16, 1) * LINES;
    const z = (i: number) => top - 7 - i * 6.6, end = (i: number) => (i % 4 === 3 ? 4 : 15);
    writing(...range(LINES).map((i) => {
      const t = Math.min(1, Math.max(0, ink - i));
      return t > 0 && z(i) > 9 ? line(m, [[-15, 0.1, z(i)], [lerp(-15, end(i), t), 0.1, z(i)]]) : "";
    }));
    const i = Math.min(LINES - 1, Math.floor(ink)), t = Math.min(1, ink - i), done = act >= 1;
    const tip: Vec3 = act <= 0 ? [26, 6, 14] : [lerp(-15, end(i), t), 2, Math.max(z(i), 9)], sway = done ? Math.sin(time * WAVE) * 1.4 : Math.sin(ink * 18) * 1.6;
    const away = mix(tip, [26, 6, 34], during(act, 0.94, 1)), tail: Vec3 = [away[0] + 13 + sway, away[1], away[2] + 27];
    vane.set(limb(m, [mix(away, tail, 0.34), mix(away, tail, 0.7), tail], [1.4, 3.6, 0.8]));
    quill(line(m, [away, tail]));
  };
};

/* ---------- Lockwood: her tricycle rolls in with a bundle of petitions ---------- */

const FRONT = { x: 33, r: 24 }, REAR = { x: -30, r: 14 }, SPOKES = 12, SPIN = 3.2;

export const tricycle: Prop = (svg) => {
  const wheel = () => ({ rim: strokes(svg, "p-rim"), spokes: strokes(svg, "p-soft"), hub: part(svg) });
  const far = wheel(), frame = strokes(svg, "p-rim"), bundle = part(svg, "tape"), tied = strokes(svg), front = wheel(), bar = strokes(svg, "p-rim"), seat = part(svg, "ink"), near = wheel(), wind = strokes(svg, "p-soft");
  const turnWheel = (w: ReturnType<typeof wheel>, m: Move, x: number, y: number, r: number, a: number) => {
    const rim = (k: number) => curve(m, (t) => [x + k * Math.cos(t * Math.PI * 2), y, r + k * Math.sin(t * Math.PI * 2)], 36);
    w.rim(rim(r - 0.5));
    w.spokes(rim(r - 3), ...range(SPOKES).map((i) => {
      const b = a + (i / SPOKES) * Math.PI * 2;
      return line(m, [[x, y, r], [x + (r - 3) * Math.cos(b), y, r + (r - 3) * Math.sin(b)]]);
    }));
    w.hub.set(ball(m, [x, y, r], 1.8));
  };
  return ({ act, time }) => {
    const roll = lerp(-34, 34, act), run = roll / 18 + time * SPIN, bob = act * Math.sin(time * 6) * 0.8;
    const m = chain(sized(0.74), turn(-0.42), onBench(roll, -1));
    const quick = -run * (FRONT.r / REAR.r), load = chain(shift(0, 0, bob), m);
    turnWheel(far, m, REAR.x, -18, REAR.r, quick);
    turnWheel(front, m, FRONT.x, 0, FRONT.r, -run);
    turnWheel(near, m, REAR.x, 18, REAR.r, quick);
    frame(line(m, [[REAR.x, -18, REAR.r], [REAR.x, 18, REAR.r]]), line(m, [[REAR.x, 0, REAR.r], [-4, 0, 30], [28, 0, 56]]), line(m, [[-8, 0, 29], [-10, 0, 47]]));
    bar(line(m, [[FRONT.x, 5, FRONT.r], [27, 5, 58], [25, 0, 74]]), line(m, [[21, -13, 76], [25, 0, 74], [21, 13, 76]]));
    seat.set(limb(m, [[-16, 0, 49], [-4, 0, 49]], [3.4, 2]));
    bundle.set(box(load, [-47, -12, 29], [-22, 12, 52]));
    tied(
      line(load, [[-47, 12, 41], [-22, 12, 41], [-22, -12, 41]]), line(load, [[-35, 12, 29], [-35, 12, 52], [-35, -12, 52]]),
      line(load, [[-22, 12, 29], [-22, 12, 52], [-22, -12, 52]]), line(load, [[-47, 12, 52], [-22, 12, 52]]),
    );
    wind(...range(3).map((i) => {
      const t = (time * 0.9 + i / 3) % 1, x = roll - 38 - 16 * t, z = 14 + i * 9;
      return time > 0 ? line(onBench(0), [[x, 0, z], [x - 8 * Math.sin(Math.PI * t), 0, z]]) : "";
    }));
  };
};
