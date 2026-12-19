import { safeNext } from "@/lib/safe-next";
import { SsoForm } from "@/components/AuthForm";

export const metadata = { title: "Single sign-on · Whitlock" };

const ERROR_MAX = 300;

export default async function SsoPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return <SsoForm next={safeNext(sp.next)} problem={(sp.error ?? "").slice(0, ERROR_MAX)} />;
}
