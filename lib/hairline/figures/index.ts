import type { Mount } from "../shapes";
import { calendar } from "./calendar";
import { clause } from "./clause";
import { columns } from "./columns";
import { files } from "./files";
import { folder } from "./folder";
import { inbox } from "./inbox";
import { letter } from "./letter";
import { matter } from "./matter";
import { people } from "./people";
import { playbook } from "./playbook";
import { prompt } from "./prompt";
import { table } from "./table";
import { thread } from "./thread";
import { timeline } from "./timeline";

/** Whitlock's own empty-screen figures, one per kind of thing the screen will hold. */
export const FIGURES = { calendar, clause, columns, files, folder, inbox, letter, matter, people, playbook, prompt, table, thread, timeline } satisfies Record<string, Mount>;
export type FigureName = keyof typeof FIGURES;
