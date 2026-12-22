// Where an injury case stands. No server code here, so the browser can use it too.

export const INJURY_STAGES = ["intake", "records", "drafting", "sent", "settled"] as const;
export type InjuryStage = (typeof INJURY_STAGES)[number];

export const STAGE_LABEL: Record<InjuryStage, string> = {
  intake: "Intake",
  records: "Gathering records",
  drafting: "Drafting demand",
  sent: "Demand sent",
  settled: "Settled",
};
