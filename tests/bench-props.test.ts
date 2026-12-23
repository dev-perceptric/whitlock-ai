import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeDom } from "./helpers/fake-svg";
import { setReducedMotion } from "../lib/hairline/motion";
import { mountProp, PROPS, type PropName } from "../lib/hairline/props/index";
import { FRAME } from "../lib/hairline/props/kit";

/** A little past the sides is fine; more would cover the next person. Any higher than the chin would cover a face. */
const ROOM = 6, CHIN = 146;
const names = Object.keys(PROPS) as PropName[];
const ACTS = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1];
const TIMES = [0, 0.8, 1.7, 3.3];

for (const name of names) {
  test(`${name}: stays on the bench and below the face through the whole act`, () => {
    const dom = fakeDom();
    const { svg } = dom.stage();
    const draw = PROPS[name](svg);
    for (const act of ACTS)
      for (const time of TIMES) {
        draw({ act, time });
        for (const [x, y] of dom.drawing(svg).points) {
          assert.ok(Number.isFinite(x) && Number.isFinite(y), "every point is a number");
          assert.ok(x >= -ROOM && x <= FRAME.width + ROOM && y >= CHIN && y <= FRAME.height, `${x},${y} at ${act}`);
        }
      }
    dom.restore();
  });

  test(`${name}: acts, goes back and cleans up`, () => {
    const dom = fakeDom();
    const { stage } = dom.stage();
    const actor = mountProp(name, stage);
    const svg = stage.childNodes[0] as unknown as SVGSVGElement;
    // Less motion: the act lands on its last pose at once and nothing keeps moving after it.
    setReducedMotion(true);
    dom.settle();
    const rest = dom.drawing(svg).text;
    actor.act(true);
    dom.settle();
    const done = dom.drawing(svg).text;
    assert.notEqual(done, rest, "the act changes the drawing");
    actor.act(false);
    dom.settle();
    assert.equal(dom.drawing(svg).text, rest, "everything goes back");
    actor.destroy();
    assert.equal(stage.childNodes.length, 0, "it takes its drawing away");
    assert.equal(dom.watching(), 0, "it leaves no observer behind");
    setReducedMotion(false);
    dom.restore();
  });
}
