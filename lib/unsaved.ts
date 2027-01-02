"use client";

import { useEffect } from "react";
import { confirmBox } from "@/components/Confirm";

// One place that knows whether typed edits would be lost. Ask mayLeave() before closing or replacing what is on screen.

let open = 0;
const ASK = "Leave without saving? Your edits to this file will be lost.";

export const mayLeave = async (): Promise<boolean> => !open || confirmBox(ASK, "Leave without saving");

/** Warn before the page closes or a link leads away while there are unsaved edits. */
export function useUnsaved(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    open += 1;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      const stays = !a || a.target === "_blank" || a.pathname.startsWith("/api/") || e.metaKey || e.ctrlKey || e.shiftKey;
      if (stays || !open) return;
      e.preventDefault();
      e.stopPropagation();
      void mayLeave().then((yes) => {
        if (!yes) return;
        const was = open;
        open = 0;
        a.click();
        open = was;
      });
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      open = Math.max(0, open - 1);
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
}
