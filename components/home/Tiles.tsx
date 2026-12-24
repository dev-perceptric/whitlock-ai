"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { TILES, type Tile } from "./scenes";

const RESET_MS = 500;
const REST_MS = 1400;
const LOOK_SHARE = 0.6;

/** What the player needs from a scene. A link is optional. */
export type Playable = Omit<Tile, "link" | "to"> & Partial<Pick<Tile, "link" | "to">>;

type CardProps = { tile: Playable; beat: number; moving: boolean; onSeen: (seen: boolean) => void; onPlay: () => void };

function Card({ tile, beat, moving, onSeen, onPlay }: CardProps) {
  const box = useRef<HTMLDivElement>(null);
  const report = useRef(onSeen);
  useEffect(() => {
    report.current = onSeen;
  });
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver(([e]) => report.current(e.isIntersecting), { threshold: LOOK_SHARE });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  const { Scene } = tile;
  return (
    <li className="k-tile">
      <div className="k-stage" ref={box} data-restart={beat === 0 || undefined}>
        <div className="k-scene" role="img" aria-label={tile.shows}><div aria-hidden="true"><Scene beat={beat} /></div></div>
        <button type="button" onClick={onPlay} aria-label={`${moving ? "Pause" : "Play"} the ${tile.title.toLowerCase()} example`}>
          {moving ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        </button>
      </div>
      <h3>{tile.title}</h3>
      <p>{tile.text}</p>
      {tile.to && <a href={tile.to}>{tile.link}</a>}
    </li>
  );
}

/**
 * Short scenes in a row. One plays at a time and the rest hold their last frame, so there's one thing to watch.
 * When a scene ends, the next one on screen starts.
 */
export function Scenes({ tiles }: { tiles: Playable[] }) {
  const [active, setActive] = useState(0);
  const [beat, setBeat] = useState(tiles[0].beats.length);
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState<boolean[]>([]);
  const last = tiles[active].beats.length;

  // The page arrives with every scene finished. People who ask for less motion keep it that way until they press play.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setBeat(0);
    setPlaying(true);
  }, []);

  const start = useCallback((i: number) => {
    setActive(i);
    setBeat(0);
  }, []);

  useEffect(() => {
    if (!playing || !seen.some(Boolean)) return;
    const next = tiles.findIndex((_, i) => i > active && seen[i]);
    const go = () => start(next >= 0 ? next : seen.findIndex(Boolean));
    if (!seen[active]) {
      const t = setTimeout(go, RESET_MS);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => (beat < last ? setBeat(beat + 1) : go()), beat < last ? tiles[active].beats[beat] : REST_MS);
    return () => clearTimeout(t);
  }, [playing, seen, active, beat, last, start, tiles]);

  const press = (i: number) => {
    if (i === active && playing) return setPlaying(false);
    if (i !== active || beat >= last) start(i);
    setPlaying(true);
  };

  return (
    <ul className="k-tiles">
      {tiles.map((t, i) => (
        <Card
          key={t.title}
          tile={t}
          beat={i === active ? beat : t.beats.length}
          moving={i === active && playing}
          onSeen={(on) => setSeen((all) => tiles.map((_, k) => (k === i ? on : Boolean(all[k]))))}
          onPlay={() => press(i)}
        />
      ))}
    </ul>
  );
}

/** The homepage's six scenes. */
export function Tiles() {
  return (
    <section className="h-wrap k-wrap" id="what">
      <h2>Six things you can hand to Whitlock</h2>
      <p className="h-sub">Here&rsquo;s each one in a few seconds. The files, people and cases are made up. Pick one to see the full example further down.</p>
      <Scenes tiles={TILES} />
    </section>
  );
}
