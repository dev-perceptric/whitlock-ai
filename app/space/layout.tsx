import { notFound } from "next/navigation";
import { getGuestContext } from "@/lib/guests";
import { getFirmSettings } from "@/lib/orgs";

/** Guests cannot open a Space while the firm has Spaces turned off. */
export default async function GuestSpaceLayout({ children }: { children: React.ReactNode }) {
  const guest = await getGuestContext();
  if (guest && !(await getFirmSettings(guest.orgId)).spaces) notFound();
  return children;
}
