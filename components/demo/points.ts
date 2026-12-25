// Where the pointer clicks on each screen in public/demo, in percent: `at` on the wide picture, `tap` on the one from a phone.
import type { DemoName } from "./demos";
import type { Point } from "./Player";

export const POINTS: Record<DemoName, { at?: Point; tap?: Point }[]> = {
  search: [{ at: [81.9, 43.1], tap: [51.3, 69.7] }, { at: [32.7, 33.5], tap: [82.5, 61] }, {}],
  tables: [{ at: [20.7, 27.2], tap: [27.7, 25.8] }, { at: [81.2, 40], tap: [81.8, 39.5] }, {}],
  consent: [{ at: [20.7, 27.2], tap: [27.7, 25.8] }, { at: [59.4, 61.2], tap: [81.8, 56.1] }, {}],
  leases: [{ at: [20.7, 27.2], tap: [27.7, 25.8] }, { at: [57, 58.8], tap: [77, 54.3] }, {}],
  drafting: [{ at: [81.9, 43.1], tap: [51.3, 69.7] }, { at: [92.1, 14.3] }, {}],
  workflows: [{ at: [86.1, 49.1], tap: [64.1, 53.3] }, { at: [81.7, 67.7], tap: [47.7, 67] }, {}],
  word: [{ at: [74.7, 33.9], tap: [25.6, 34.4] }, { at: [79.2, 87.5] }, {}],
  email: [{ at: [77.3, 42.9], tap: [33.1, 44.9] }, {}],
  chronology: [{}, { at: [80.9, 78.8] }, {}],
  specials: [{ at: [90.5, 46.4], tap: [76.3, 36.1] }, {}],
  demand: [{ at: [85.2, 38.2], tap: [64.9, 65.7] }, { at: [77.9, 44.2], tap: [78.2, 48.5] }, {}],
  dates: [{}, {}],
  accident: [{ at: [81.7, 67.7], tap: [50, 58.2] }, {}],
  deposition: [{ at: [81.7, 67.7], tap: [50, 58.2] }, {}],
  discovery: [{ at: [81.7, 83.1], tap: [48.2, 75] }, {}],
  abstract: [{ at: [81.7, 67.7], tap: [50, 58.3] }, {}],
  diligence: [{ at: [81.7, 77.8], tap: [52, 68.6] }, {}],
  timeline: [{ at: [29.3, 27.2], tap: [69.3, 50] }, { at: [36.1, 63.2], tap: [38, 50] }, {}],
  events: [{ at: [29.3, 27.2], tap: [45, 25.8] }, {}],
  nda: [{ at: [61.8, 6.1], tap: [37.1, 21.6] }, { at: [55.5, 28.5], tap: [22.8, 20.7] }, {}],
  purchase: [{ at: [61.8, 6.1], tap: [37.1, 21.6] }, { at: [55.5, 28.5], tap: [58, 20.4] }, {}],
  employment: [{ at: [61.8, 6.1], tap: [37.1, 21.6] }, { at: [55.5, 28.5], tap: [22.8, 25.6] }, {}],
  severance: [{ at: [61.8, 6.1], tap: [37.1, 21.6] }, { at: [55.5, 28.5], tap: [22.8, 25.5] }, {}],
  knew: [{ at: [93.5, 41.4], tap: [85.6, 63.4] }, {}],
  cites: [{ at: [56.5, 22.3], tap: [32.8, 41] }, {}],
  closing: [{}, {}],
  build: [{ at: [77, 51], tap: [70.8, 70.6] }, {}],
  records: [{ at: [88.9, 57.1], tap: [71.6, 29.7] }, {}],
};
