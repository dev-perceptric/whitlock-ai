import type { FigureName } from "./hairline/figures";

/** The drawing on each built-in workflow's card, by the workflow's name. */
export const WORKFLOW_FIGURES: Record<string, FigureName> = {
  "NDA review": "nda",
  "Deposition summary": "transcript",
  "Lease abstract": "house",
  "Medical timeline and demand letter": "pulse",
  "Purchase agreement summary": "puzzle",
  "Change of control check": "switches",
  "Credit agreement review": "repayments",
  "Guarantee review": "shield",
  "Shareholder agreement review": "shares",
  "Compare two agreements": "scales",
  "Due diligence issues list": "lens",
  "Chronology from documents": "clock",
  "Discovery request responses": "stamp",
  "Complaint summary and deadlines": "gavel",
  "Deposition outline": "microphone",
  "Lease renewal deadlines": "keys",
  "Estoppel certificate draft": "certificate",
  "Employment agreement check": "badge",
  "Severance agreement review": "severed",
  "Handbook policy check": "handbook",
  "Medical bills summary": "coins",
  "Accident report summary": "car",
  "Client update email": "plane",
};

/** The drawing for a workflow the firm built or renamed. */
export const OWN_WORKFLOW: FigureName = "workflow";

export const figureFor = (name: string): FigureName => (Object.hasOwn(WORKFLOW_FIGURES, name) ? WORKFLOW_FIGURES[name] : OWN_WORKFLOW);
