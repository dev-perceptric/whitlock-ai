import type { Mount } from "../shapes";
import type { FigureMount, Tour } from "../stage";
import { mount as branches } from "./branches";
import { mount as drawer } from "./drawer";
import { mount as format } from "./format";
import { mount as padlock } from "./padlock";
import { mount as settle } from "./settle";
import { mount as sieve } from "./sieve";
import { mount as stack } from "./stack";
import { mount as vault } from "./vault";

/** One of Hairline's own drawings, set up the way Whitlock's are. `strength` is the figure's own setting, and `tour` where the unseen pointer goes. */
const own = (engine: FigureMount, strength: number, tour: Tour): Mount => (stage, svg) => {
  const figure = engine({ stage, svg, read: { textContent: "" } }, strength);
  return { tour, destroy: () => figure.destroy() };
};

export const LIBRARY = {
  branches: own(branches, 3, [[120, 130], [250, 170], [320, 220], null]),
  drawer: own(drawer, 28, [[200, 90], [200, 220], [200, 150], null]),
  format: own(format, 14, [[290, 162], [199, 168], [135, 200], null]),
  padlock: own(padlock, 90, [[90, 160], [200, 150], null]),
  settle: own(settle, 150, [[300, 110], [203, 155], null]),
  sieve: own(sieve, 20, [[200, 90], [200, 220], [200, 150], null]),
  stack: own(stack, 38, [[200, 250], [200, 216], [200, 199], null]),
  vault: own(vault, 900, [[150, 90], [250, 120], [240, 220], [140, 200], null]),
} satisfies Record<string, Mount>;
