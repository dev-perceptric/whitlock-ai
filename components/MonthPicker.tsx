"use client";

import { useRouter } from "next/navigation";
import { Select } from "./Select";

/** Picks the month on the AI use page. */
export function MonthPicker({ month, months }: { month: string; months: string[] }) {
  const router = useRouter();
  const label = (m: string) => new Date(`${m}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return <Select aria-label="Month" data-testid="use-month" value={month} options={months.map((m) => ({ value: m, label: label(m) }))} onChange={(m) => router.push(`/settings/usage?month=${m}`)} />;
}
