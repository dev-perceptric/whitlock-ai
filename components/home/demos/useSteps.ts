"use client";

import { useEffect, useRef, useState } from "react";
import { useSeen } from "../useSeen";

const STEP_MS = 650;

/** Counts from 0 to `total`, one step at a time, once the demo has scrolled into view. `restart` plays it again. */
export function useSteps(total: number) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box, 0.5, true);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!seen || step >= total) return;
    const t = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [seen, step, total]);
  return { box, step, done: step >= total, restart: () => setStep(0) };
}
