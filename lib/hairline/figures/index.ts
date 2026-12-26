import { LIBRARY } from "../library";
import type { Mount } from "../shapes";
import { badge } from "./badge";
import { binder } from "./binder";
import { calendar } from "./calendar";
import { car } from "./car";
import { certificate } from "./certificate";
import { clause } from "./clause";
import { clock } from "./clock";
import { coins } from "./coins";
import { columns } from "./columns";
import { court } from "./court";
import { files } from "./files";
import { folder } from "./folder";
import { gavel } from "./gavel";
import { handbook } from "./handbook";
import { house } from "./house";
import { inbox } from "./inbox";
import { keys } from "./keys";
import { lens } from "./lens";
import { letter } from "./letter";
import { mail } from "./mail";
import { mailbox } from "./mailbox";
import { matter } from "./matter";
import { microphone } from "./microphone";
import { nda } from "./nda";
import { people } from "./people";
import { phone } from "./phone";
import { plane } from "./plane";
import { playbook } from "./playbook";
import { podium } from "./podium";
import { prompt } from "./prompt";
import { pulse } from "./pulse";
import { puzzle } from "./puzzle";
import { repayments } from "./repayments";
import { scales } from "./scales";
import { severed } from "./severed";
import { shares } from "./shares";
import { shield } from "./shield";
import { sorter } from "./sorter";
import { stamp } from "./stamp";
import { switches } from "./switches";
import { table } from "./table";
import { thread } from "./thread";
import { timeline } from "./timeline";
import { transcript } from "./transcript";
import { vaults } from "./vaults";
import { workflow } from "./workflow";

/** Whitlock's own drawings: one for each kind of thing an empty screen will hold, and one for each workflow. The last few are Hairline’s own. */
export const FIGURES = {
  badge,
  binder,
  calendar,
  car,
  certificate,
  clause,
  clock,
  coins,
  columns,
  court,
  files,
  folder,
  gavel,
  handbook,
  house,
  inbox,
  keys,
  lens,
  letter,
  mail,
  mailbox,
  matter,
  microphone,
  nda,
  people,
  phone,
  plane,
  playbook,
  podium,
  prompt,
  pulse,
  puzzle,
  repayments,
  scales,
  severed,
  shares,
  shield,
  sorter,
  stamp,
  switches,
  table,
  thread,
  timeline,
  transcript,
  vaults,
  workflow,
  ...LIBRARY,
} satisfies Record<string, Mount>;
export type FigureName = keyof typeof FIGURES;
