// Line icons drawn with SVG paths (the same set as the design mockup), so there is no icon package to install.
const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4",
  home: "M4 10.5L12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
  folder: "M3 6.5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z",
  pen: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  chart: "M5 20v-8M11 20V5M17 20v-5M3 20h18",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  book: "M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2zM5 20a2 2 0 0 0 2 1h12v-3",
  plus: "M12 5v14M5 12h14",
  scale: "M12 4v16M8 20h8M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  upload: "M12 16V4M7 9l5-5l5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  sparkle: "M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9zM18.5 15l.8 2l2 .8l-2 .8l-.8 2l-.8-2l-2-.8l2-.8z",
  download: "M12 4v11M7 10.5l5 5l5-5M4 20h16",
  pin: "M12 21s-6-5.8-6-11a6 6 0 0 1 12 0c0 5.2-6 11-6 11zM12 8a2 2 0 1 0 0 4a2 2 0 0 0 0-4z",
  shield: "M12 3l7 3v6c0 4.5-3 7.5-7 9c-4-1.5-7-4.5-7-9V6z",
  clock: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8v4l3 2",
  status: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z",
  layers: "M12 3l9 5l-9 5l-9-5zM3 13l9 5l9-5",
  cross: "M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z",
  hash: "M5 9h14M5 15h14M10 4L8 20M16 4l-2 16",
  alert: "M12 4l9 16H3zM12 10v4M12 17v.5",
  check: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM8.5 12l2.5 2.5l4.5-4.5",
  tick: "M5 12.5l4.5 4.5L19 7",
  circle: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  dollar: "M12 3v18M16 7.5C15.5 6 14 5 12 5C9.5 5 8 6.3 8 8s1.5 2.5 4 3s4 1.4 4 3.2s-1.6 3-4 3c-2.1 0-3.6-1-4-2.6",
  file: "M7 3h7l5 5v13H7zM14 3v5h5",
  text: "M4 7V5h16v2M12 5v14M9 19h6",
  target: "M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 11.5v1",
  wand: "M4 20L15 9M14 4v2M19 9h2M17.5 5.5l1.5-1.5M15.5 7.5l1 1",
  users: "M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14c2 .7 3 2.8 3 6",
  user: "M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8zM4 21c1-4 4.5-6 8-6s7 2 8 6",
  chat: "M5 5h14v10H9l-4 4z",
  vault: "M4 5h16v14H4zM12 9v6M9 12h6",
  flow: "M6 6h5v5H6zM13 13h5v5h-5zM11 8.5h4v4.5",
  timeline: "M7 4v16M7 7h10M7 12h7M7 17h11",
  gap: "M4 12h5M15 12h5M9 8v8M15 8v8",
  flag: "M5 21V4M5 4h11l-2 4 2 4H5",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  logout: "M14 4h5v16h-5M10 8l-4 4l4 4M6 12h10",
  car: "M4 16v-3.5L6 7.5h12l2 5V16M4 16h16M6.5 16v2M17.5 16v2M4 12.5h16M7.5 14h1M15.5 14h1",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
