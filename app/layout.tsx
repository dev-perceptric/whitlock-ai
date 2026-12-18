import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Whitlock",
  description: "AI workspace for law firms: chat, Vault, and workflows.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
