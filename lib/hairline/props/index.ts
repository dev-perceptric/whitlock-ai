import { reducedMotion, tdone, tset, tval, tween } from "../motion";
import { disposer, mk, register } from "../stage";
import { bench, FRAME, type Prop } from "./kit";
import { books, contract, gap, hat, petition, tricycle } from "./objects";

export const PROPS = { contract, gap, books, hat, petition, tricycle } satisfies Record<string, Prop>;
export type PropName = keyof typeof PROPS;

export type Actor = {
  /** Starts the act, or puts everything back. */
  act(on: boolean): void;
  destroy(): void;
};

const ACT_MS = 2800, REST_MS = 900;

/** Draws a bench with one object on it into `stage` and joins Hairline's loop, which sleeps while they are off screen. */
export function mountProp(name: PropName, stage: HTMLElement): Actor {
  const bag = disposer(), svg = mk("svg", { viewBox: `0 0 ${FRAME.width} ${FRAME.height}` }, stage);
  bench(svg);
  const draw = PROPS[name](svg), act = tween(0, ACT_MS);
  let on = false, time = 0;
  const loop = register(stage, (dt, now) => {
    const a = tval(act, now);
    // With less motion asked for, the act lands on its last pose and holds still.
    const moving = !reducedMotion();
    if (a <= 0 || !moving) time = 0;
    else time += dt;
    draw({ act: a, time });
    return (on && moving) || !tdone(act, now);
  });
  bag.add(() => svg.remove());
  bag.add(loop.unregister);
  return {
    act: (next) => {
      if (on === next) return;
      on = next;
      act.dur = on ? ACT_MS : REST_MS;
      tset(act, on ? 1 : 0, performance.now(), 0);
      loop.wake();
    },
    destroy: bag.dispose,
  };
}
