import { Briefcase, Building2, Gavel, HeartPulse, House, Users, type LucideIcon } from "lucide-react";
import type { PracticeArea } from "@/lib/templates";

const ICONS: Record<PracticeArea, LucideIcon> = {
  General: Briefcase,
  Corporate: Building2,
  Litigation: Gavel,
  "Real estate": House,
  Employment: Users,
  "Personal injury": HeartPulse,
};

/** The small picture for a practice area. An area we don't know gets the general one. */
export function AreaIcon({ area, size = 14 }: { area: string; size?: number }) {
  const Icon = Object.hasOwn(ICONS, area) ? ICONS[area as PracticeArea] : Briefcase;
  return <Icon size={size} aria-hidden />;
}
