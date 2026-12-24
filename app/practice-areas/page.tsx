import { redirect } from "next/navigation";
import { platformPath } from "@/lib/platform";

/** The Practice Workflows page already lists every area, so a shortened address goes there. */
export default function PracticeAreas() {
  redirect(platformPath("practice-workflows"));
}
