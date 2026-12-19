import { ResetForm } from "@/components/AuthForm";

export const metadata = { title: "Set a new password · Whitlock" };

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ResetForm token={token} />;
}
