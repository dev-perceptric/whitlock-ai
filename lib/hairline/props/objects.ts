import { lerp, type Vec2, type Vec3 } from "../iso";
import {
  at, ball, band, box, chain, curve, during, lean, limb, line, mix, onBench, part, shift, sized, spun, strokes, turn, wrap,
  type Move, type Prop,
} from "./kit";

/** One object for each feature on the homepage, at work on the bench in front of a photo. One part of each is pink. */

const WAVE = 2.2;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
/** How far step `i` of `n` has got, with each step starting before the last one ends. */
const step = (act: number, i: number, n: number) => during(act, i / (n + 1.5), (i + 2.5) / (n + 1.5));
/** The corners of a flat sheet standing up and facing the viewer. */
const corners = (x0: number, z0: number, x1: number, z1: number, y = 0): Vec3[] => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
const sheet = (m: Move, x0: number, z0: number, x1: number, z1: number, y = 0) => wrap(m, corners(x0, z0, x1, z1, y));

/* ---------- Assistant: a glass moves along the file, stops at the gap, and the page you asked for drops in ---------- */

const PAGES = 5, GAP = 3;

export const search: Prop = (svg) => {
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

/* ---------- Review tables: a table fills in on a laptop, one file at a time ---------- */

const ROWS = 5, COLS = 4, SCREEN = { half: 34, low: 4, high: 50 };

export const table: Prop = (svg) => {
  const m = chain(turn(-0.2), onBench(32, -2)), { half, low, high } = SCREEN;
  part(svg, "ink").set(box(m, [-half - 3, -1.5, 1], [half + 3, 0, high + 3]));
  part(svg, "paper").set(sheet(m, -half, low, half, high, 0.1));
  part(svg, "paper").set(box(m, [-half - 6, 0, 0], [half + 6, 13, 2]));
  const wide = (half * 2) / COLS, tall = (high - low) / (ROWS + 1);
  const x = (c: number) => -half + c * wide, z = (r: number) => high - (r + 1) * tall;
  const answers = part(svg, "tape");
  strokes(svg, "p-soft")(
    ...range(ROWS).map((r) => line(m, [[-half, 0.2, z(r)], [half, 0.2, z(r)]])),
    ...range(COLS - 1).map((c) => line(m, [[x(c + 1), 0.2, low], [x(c + 1), 0.2, high]])),
  );
  strokes(svg, "p-bold")(...range(COLS).map((c) => line(m, [[x(c) + 3.5, 0.2, high - tall / 2], [x(c) + 11, 0.2, high - tall / 2]])));
  const names = strokes(svg), words = strokes(svg);
  names(...range(ROWS).map((r) => line(m, [[x(0) + 3.5, 0.2, z(r) - tall / 2], [x(0) + (r % 2 ? 10 : 13), 0.2, z(r) - tall / 2]])));
  return ({ act }) => {
    // The last column is the one you asked for, so it turns pink on the way down.
    const down = during(act, 0.1, 0.95);
    answers.show(down > 0.01);
    answers.set(sheet(m, x(COLS - 1), lerp(z(0), low, down), half, z(0), 0.15));
    words(...range(ROWS).flatMap((r) => range(COLS - 1).map((k) => {
      const c = k + 1, start = (r * (COLS - 1) + k) / (ROWS * (COLS - 1) + 4), t = during(act, start, start + 0.2);
      return t > 0 ? line(m, [[x(c) + 3.5, 0.3, z(r) - tall / 2], [x(c) + 3.5 + (6 + ((r * 5 + c * 3) % 5)) * t, 0.3, z(r) - tall / 2]]) : "";
    })));
  };
};

/* ---------- Workflows: one push sets off every step, and the last one finishes the page ---------- */

const TILES = 6, APART = 16.5, TALL = 30, THICK = 3.4, LEANING = 1.05;

export const dominoes: Prop = (svg) => {
  const place = chain(turn(-0.22), onBench(-66, 1));
  const page = part(svg, "paper"), done = part(svg, "tape"), lines = strokes(svg, "p-soft"), tick = strokes(svg, "p-bold");
  // Drawn from the far end back, so each tile comes to rest on top of the one it knocked over.
  const tiles = range(TILES).map((i) => ({ i, block: part(svg, "paper"), dot: strokes(svg, "p-bold") })).reverse();
  return ({ act }) => {
    tiles.forEach(({ i, block, dot }) => {
      // Falling speeds up, the way things do.
      const from = i * 0.12, t = Math.min(1, Math.max(0, (act - from) / 0.2));
      const m = chain(lean(LEANING * t * t), shift(i * APART, 0, 0), place);
      block.set(box(m, [-THICK, -9, 0], [0, 9, TALL]));
      dot(line(m, [[-THICK, -4, TALL * 0.5], [-THICK, 4, TALL * 0.5]]));
    });
    const hit = during(act, 0.78, 0.9), hop = Math.sin(Math.PI * during(act, 0.78, 1)) * 4;
    const m = chain(turn(-0.1), onBench(57, -3), shift(0, 0, hop));
    page.show(hit < 0.5);
    done.show(hit >= 0.5);
    page.set(sheet(m, -14, 0, 14, 40));
    done.set(sheet(m, -14, 0, 14, 40));
    lines(...[34, 28].map((z, k) => line(m, [[-9, 0.1, z], [k ? 3 : 9, 0.1, z]])));
    const t = during(act, 0.86, 1), a: Vec3 = [-7, 0.2, 14], b: Vec3 = [-2, 0.2, 8], c: Vec3 = [8, 0.2, 21];
    tick(t <= 0 ? "" : line(m, t < 0.35 ? [a, mix(a, b, t / 0.35)] : [a, b, mix(b, c, (t - 0.35) / 0.65)]));
  };
};

/* ---------- Injury cases: a tower of records presses into one bound file ---------- */

const BOOKS = 8, LOOSE = 7.4;

export const records: Prop = (svg) => {
  const file = part(svg, "tape"), fileLines = strokes(svg), tower = range(BOOKS).map(() => ({ block: part(svg, "paper"), lines: strokes(svg, "p-soft") }));
  const place = chain(turn(-0.42), onBench(42, 0));
  return ({ act }) => {
    const lid = 7 + 15 * act;
    file.set(box(place, [-17, -11, 0], [17, 11, lid]));
    fileLines(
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
