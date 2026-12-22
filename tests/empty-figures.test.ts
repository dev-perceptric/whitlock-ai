import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fakeDom } from "./helpers/fake-svg";
import { FIGURES, type FigureName } from "../lib/hairline/figures/index";

const FRAME = { width: 400, height: 320 };
/** Room for half a stroke at the edge of the frame. */
const EDGE = 2;
const names = Object.keys(FIGURES) as FigureName[];

for (const name of names) {
  test(`${name}: draws inside its frame at rest and at every stop`, () => {
    const dom = fakeDom();
    const { stage, svg } = dom.stage();
    const figure = FIGURES[name](stage, svg);
    dom.settle();
    const stops = figure.tour.filter((s) => s !== null);
    assert.ok(stops.length >= 2, "the tour shows at least two answers");
    assert.equal(figure.tour.at(-1), null, "the tour ends by letting go");
    const poses = [dom.drawing(svg)];
    for (const stop of stops) {
      dom.point(stage, stop);
      dom.settle();
      poses.push(dom.drawing(svg));
    }
    for (const pose of poses) {
      assert.ok(pose.points.length > 100, "there is a drawing");
      for (const [x, y] of pose.points) {
        assert.ok(Number.isFinite(x) && Number.isFinite(y), "every point is a number");
        assert.ok(x >= EDGE && x <= FRAME.width - EDGE && y >= EDGE && y <= FRAME.height - EDGE, `${x},${y} is inside the frame`);
      }
    }
    assert.notEqual(poses[1].text, poses[0].text, "it answers the pointer");
    assert.notEqual(poses[2].text, poses[1].text, "it answers a second stop differently");
    dom.leave(stage);
    dom.settle();
    assert.equal(dom.drawing(svg).text, poses[0].text, "it goes back to rest");
    figure.destroy();
    assert.equal(svg.childNodes.length, 0, "it takes its drawing away");
    assert.equal(dom.listening(stage), 0, "it stops listening");
    assert.equal(dom.watching(), 0, "it leaves no observer behind");
    dom.restore();
  });
}

test("every empty screen uses a figure, and the old box is gone", () => {
  const used = new Set<string>();
  for (const root of ["app", "components"])
    for (const file of readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"))) {
      const text = readFileSync(path.join(root, file), "utf8");
      if (file !== "EmptyState.tsx") assert.doesNotMatch(text, /className="empty"/, file);
      // <EmptyState figure="matter"  matches; <EmptyState title="x"  does not. https://regex101.com/?regex=%3CEmptyState%5Cs%2Bfigure%3D%22%28%5Cw%2B%29%22&flags=g&testString=%3CEmptyState%20figure%3D%22matter%22
      for (const m of text.matchAll(/<EmptyState\s+figure="(\w+)"/g)) used.add(m[1]);
    }
  assert.deepEqual([...used].sort(), [...names].sort());
});
