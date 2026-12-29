import type { LucideIcon } from "lucide-react";

/** The small line above a heading. */
export const Eyebrow = ({ icon: Icon, children }: { icon: LucideIcon; children: string }) => (
  <p className="f-brow"><Icon size={13} strokeWidth={1.75} aria-hidden />{children}</p>
);
