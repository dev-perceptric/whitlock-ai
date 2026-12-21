import { redirect } from "next/navigation";
import { getOrgContext } from "@/lib/auth";

export default async function Home() {
  const ctx = await getOrgContext();
  redirect(ctx ? "/matters" : "/login");
}
