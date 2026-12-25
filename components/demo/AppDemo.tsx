import type { LucideIcon } from "lucide-react";
import { DemoPicker as Picker } from "./DemoPicker";
import { DEMOS, type DemoName, type Step } from "./demos";
import { STEP_ICON } from "./icons";
import { Player, type Frame } from "./Player";
import { POINTS } from "./points";

const frames = (name: DemoName): Frame[] =>
  (DEMOS[name] as Step[]).map(({ icon, label, alt }, i) => {
    const Icon = STEP_ICON[icon];
    return { icon: <Icon size={19} aria-hidden />, label, alt, src: `/demo/${name}-${i + 1}`, ...POINTS[name][i] };
  });

/** One job in the app itself, a screen for each step. */
export const AppDemo = ({ name }: { name: DemoName }) => <Player frames={frames(name)} />;

export type Pick = { name: string; icon: LucideIcon; demo: DemoName; /** A sentence under the demo, and where to read more. */ text?: string; href?: string };

/** Pick one of several jobs, and see it in the app. */
export const DemoPicker = ({ items, label }: { items: Pick[]; label: string }) => (
  <Picker label={label} items={items.map(({ icon: Icon, demo, ...rest }) => ({ ...rest, icon: <Icon size={24} strokeWidth={1.75} aria-hidden />, frames: frames(demo) }))} />
);
