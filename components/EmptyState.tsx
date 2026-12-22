import type { ReactNode } from "react";
import type { FigureName } from "@/lib/hairline/figures";
import { Drawing } from "./Drawing";

/** What a screen shows before it has anything in it: a drawing of what goes there, how to start, and one button to do it. */
export function EmptyState({ figure, title, action, children }: { figure: FigureName; title?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      <Drawing figure={figure} />
      {title && <div className="em-title">{title}</div>}
      {children}
      {action && <div className="em-action">{action}</div>}
    </div>
  );
}
