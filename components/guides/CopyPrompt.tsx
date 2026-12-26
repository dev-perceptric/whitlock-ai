"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

const SHOWN_MS = 2000;

/** A prompt in a box, with a button that copies it. */
export function CopyPrompt({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), SHOWN_MS);
  }
  return (
    <div className="g-prompt">
      <button type="button" onClick={() => void copy()} aria-live="polite">
        {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? "Copied" : "Copy prompt"}
      </button>
      <pre>{text}</pre>
    </div>
  );
}
