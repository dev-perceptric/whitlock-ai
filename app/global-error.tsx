"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

/** The last resort, when even the app's frame breaks. It brings its own html and body. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <ErrorScreen error={error} retry={retry} />
      </body>
    </html>
  );
}
