import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeDom } from "./helpers/fake-svg";
import { line, type Outcome } from "../lib/hairline/line";

const OUTCOMES: Outcome[] = ["answer", "table", "redline", "list", "timeline", "bills", "letter"];
const FRAME = { width: 1200, height: 430 };
const LAP_FRAMES = 900;

for (const outcome of OUTCOMES) {
  test(`${outcome}: the process runs its three steps in order, inside its frame`, () => {
    const dom = fakeDom();
    const { stage, svg } = dom.stage();
    const steps: number[] = [];
    let last = 0;
    const drawn = line(stage, svg, {
      outcome,
      onStep: (step, done) => {
        assert.ok(done >= 0 && done <= 1, `${done} is a share of the step`);
        if (step !== steps.at(-1)) steps.push(step);
        else assert.ok(done >= last, "a step never runs backwards");
        last = done;
      },
    });
    for (let i = 0; i < LAP_FRAMES; i++) {
      dom.frame();
      if (i % 20) continue;
      for (const [x, y] of dom.drawing(svg).points) assert.ok(x >= 0 && x <= FRAME.width && y >= 0 && y <= FRAME.height, `${x},${y} is inside the frame`);
    }
    assert.deepEqual(steps.slice(0, 4), [0, 1, 2, 0], "it starts again after the last step");
    drawn.go(2);
    dom.frame();
    assert.equal(steps.at(-1), 2, "a step can be picked");
    drawn.play(false);
    dom.settle();
    const held = dom.drawing(svg).text;
    dom.frame();
    assert.equal(dom.drawing(svg).text, held, "it holds still when paused");
    drawn.destroy();
    assert.equal(svg.childNodes.length, 0, "it takes its drawing away");
    assert.equal(dom.listening(stage), 0, "it stops listening");
    assert.equal(dom.watching(), 0, "it leaves no observer behind");
    dom.restore();
  });
}
