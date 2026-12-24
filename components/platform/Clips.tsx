"use client";

import { useMemo } from "react";
import { Scenes } from "@/components/home/Tiles";
import { CLIPS, type ClipName } from "./scenes";

/** Points shown as short scenes that play one after another. */
export function Clips({ items }: { items: { clip: ClipName; title: string; text: string }[] }) {
  const tiles = useMemo(() => items.map(({ clip, title, text }) => {
    // Homepage scenes come with a link to a part of the homepage, so leave that behind.
    const { shows, beats, Scene } = CLIPS[clip];
    return { shows, beats, Scene, title, text };
  }), [items]);
  return <div className="p-clips"><Scenes tiles={tiles} /></div>;
}
