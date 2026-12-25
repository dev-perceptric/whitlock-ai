"use client";

import { useMemo } from "react";
import { Scenes } from "@/components/home/Tiles";
import { CLIPS, type ClipName } from "./scenes";

/** Points shown as short scenes that play one after another. */
export function Clips({ items }: { items: { clip: ClipName; title: string; text: string }[] }) {
  const tiles = useMemo(() => items.map(({ clip, title, text }) => ({ ...CLIPS[clip], title, text })), [items]);
  return <div className="p-clips"><Scenes tiles={tiles} /></div>;
}
