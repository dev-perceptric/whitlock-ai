"use client";

import { useEffect, useRef, useState } from "react";
import { useSeen } from "../useSeen";

const STEP_MS = 480;

/**
 * Counts from 0 to `total`, one step at a time. It starts when the demo scrolls into view, or with `auto` off, when
 * `restart` is called. People who ask for less motion go straight to the end.
 */
export function useSteps(total: number, auto = true) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box, 0.2, true);
  const [going, setGoing] = useState(auto);
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setStep(total);
  }, [total]);
  useEffect(() => {
    if (!going || !seen || step >= total) return;
    const t = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [going, seen, step, total]);
  const restart = () => {
    setGoing(true);
    setStep(0);
  };
  return { box, step, going, done: step >= total, restart };
}
