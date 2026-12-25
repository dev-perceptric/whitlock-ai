import {
  AlarmClock, BookCheck, Briefcase, Building, Building2, CalendarClock, CalendarDays, Car, CircleAlert, ClipboardList, Coins, CopyMinus, Cpu, Factory, FileLock2, FilePen, Files, FileSearch,
  FileText, FolderOpen, FolderSearch, Gavel, Handshake, HeartPulse, IdCard, KeyRound, Landmark, Layers, ListChecks, Mail, MessageSquareText, MessagesSquare, Mic, Quote,
  Repeat2, Scale, ScanText, Search, Send, Sparkles, SquareCheckBig, Stethoscope, Store, Table2, WalletCards, Workflow, Zap, type LucideIcon,
} from "lucide-react";
import type { IndustrySlug } from "@/lib/industries";
import type { PlatformSlug } from "@/lib/platform";
import type { AreaSlug } from "@/lib/practice-areas";
import type { TeamSlug } from "@/lib/teams";
import type { UseSlug } from "@/lib/use-cases";

/** One icon for each page. */
export const PAGE_ICON: Record<PlatformSlug | AreaSlug | UseSlug | IndustrySlug | TeamSlug, LucideIcon> = {
  "matter-intelligence": Search,
  "document-review-matrix": Table2,
  "work-product-drafting": FilePen,
  "practice-workflows": Workflow,
  "redlining-and-matter-email": ListChecks,
  "medical-chronologies": HeartPulse,
  "medical-specials": Coins,
  "settlement-demands": Mail,

  "personal-injury": Car,
  litigation: Gavel,
  corporate: Briefcase,
  "real-estate": Building2,
  employment: IdCard,

  "nda-review": FileLock2,
  "purchase-agreement-review": Handshake,
  "change-of-control-review": Repeat2,
  "diligence-issues-lists": FolderSearch,
  "deposition-digests": Mic,
  "case-chronologies": CalendarDays,
  "discovery-responses": MessagesSquare,
  "lease-abstracts": KeyRound,
  "employment-agreement-review": IdCard,
  "severance-review": ClipboardList,

  energy: Zap,
  healthcare: Stethoscope,
  "financial-services": WalletCards,
  technology: Cpu,
  manufacturing: Factory,
  retail: Store,

  "in-house": Building,
  "law-firms": Scale,
};

/** The icons on the steps of a demo. The demos name them, so the tests can read the demos without drawing anything. */
export const STEP_ICON = {
  AlarmClock, BookCheck, CalendarClock, CalendarDays, CircleAlert, ClipboardList, Coins, CopyMinus, FilePen, FileSearch, FileText, Files, FolderOpen, Gavel, Landmark,
  Layers, ListChecks, Mail, MessageSquareText, Quote, Scale, ScanText, Search, Send, Sparkles, SquareCheckBig, Table2, Workflow,
};
export type StepIcon = keyof typeof STEP_ICON;
