"use client";

import { useCallback, useMemo, useState } from "react";
import type { Block } from "@/lib/word-text";

/** A paragraph that is being typed in: one from the file, or a new one after it. */
export type Spot = { i: number; id?: number };
export type New = { id: number; text: string };
/** `texts[i]` is what a paragraph says now, or null when it is taken out. */
type Edits = { texts: Record<number, string | null>; added: Record<number, New[]> };

const NONE: Edits = { texts: {}, added: {} };
export const sameSpot = (a: Spot | null, b: Spot) => a?.i === b.i && a.id === b.id;

const without = <T,>(all: Record<number, T>, i: number): Record<number, T> => Object.fromEntries(Object.entries(all).filter(([k]) => Number(k) !== i));

/** The edits to a file that are not saved yet, and which paragraph has the cursor. */
export function useTyping(blocks: Block[]) {
  const [edits, setEdits] = useState<Edits>(NONE);
  const [at, setAt] = useState<{ spot: Spot; caret: number } | null>(null);
  const [nextId, setNextId] = useState(1);
  const original = useMemo(() => new Map(blocks.map((b) => [b.i, b.text])), [blocks]);

  const set = useCallback(
    (spot: Spot, text: string) =>
      setEdits((e) => {
        if (spot.id !== undefined) return { ...e, added: { ...e.added, [spot.i]: (e.added[spot.i] ?? []).map((n) => (n.id === spot.id ? { ...n, text } : n)) } };
        return { ...e, texts: text === original.get(spot.i) ? without(e.texts, spot.i) : { ...e.texts, [spot.i]: text } };
      }),
    [original],
  );

  /** Enter: the words after the cursor move into a new paragraph. */
  function split(spot: Spot, text: string, caret: number) {
    const fresh: New = { id: nextId, text: text.slice(caret).trimStart() };
    setNextId(nextId + 1);
    set(spot, caret < text.length ? text.slice(0, caret).trimEnd() : text);
    setEdits((e) => {
      const list = e.added[spot.i] ?? [];
      const place = spot.id === undefined ? 0 : list.findIndex((n) => n.id === spot.id) + 1;
      return { ...e, added: { ...e.added, [spot.i]: [...list.slice(0, place), fresh, ...list.slice(place)] } };
    });
    setAt({ spot: { i: spot.i, id: fresh.id }, caret: 0 });
  }

  function remove(spot: Spot) {
    setEdits((e) => (spot.id === undefined ? { ...e, texts: { ...e.texts, [spot.i]: null } } : { ...e, added: { ...e.added, [spot.i]: (e.added[spot.i] ?? []).filter((n) => n.id !== spot.id) } }));
    setAt(null);
  }

  const restore = (i: number) => setEdits((e) => ({ ...e, texts: without(e.texts, i) }));
  const clear = useCallback(() => {
    setEdits(NONE);
    setAt(null);
  }, []);

  const typed = Object.entries(edits.texts).map(([i, text]) => ({ paragraph: Number(i), was: original.get(Number(i)) ?? "", text: text?.trim() ? text : null }));
  const added = Object.entries(edits.added).flatMap(([i, list]) => {
    const texts = list.map((n) => n.text).filter((t) => t.trim());
    return texts.length ? [{ after: Number(i), texts }] : [];
  });
  const count = typed.length + added.reduce((n, a) => n + a.texts.length, 0);
  return { edits, at, setAt, set, split, remove, restore, clear, typed, added, count };
}

export type Typing = ReturnType<typeof useTyping>;
