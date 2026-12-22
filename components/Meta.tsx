import type { LucideIcon } from "lucide-react";

const ICON = 14;

/** One small detail with its icon. The label names the icon for screen readers and on hover. */
export function MetaItem({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <span className="meta-item" title={label}>
      <Icon size={ICON} aria-hidden />
      <span className="sr-only">{label}: </span>
      {children}
    </span>
  );
}

/** A line of small details. */
export function Meta({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`meta ${className}`}>{children}</div>;
}
