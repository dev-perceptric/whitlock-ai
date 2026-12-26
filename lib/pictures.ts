// The pictures an article can show with [shot name]: pages of other websites with the line that matters marked, screens of
// Whitlock, and drawings that explain a point. Each file is public/blog/shots/<name>.webp.
import PICTURES from "@/content/pictures.json";

export type Picture = {
  /** Size of the file. It's saved at twice the size it should be shown. */
  w: number;
  h: number;
  /** What the picture says, for a reader who can't see it. */
  alt: string;
  /** Size of public/blog/shots/<name>-phone.webp, a narrow version for small screens. */
  phone?: { w: number; h: number };
  /** The page it was taken from. */
  source?: { label: string; url: string };
};

const ALL: Record<string, Picture> = PICTURES;

export const pictureSrc = (name: string) => `/blog/shots/${name}.webp`;

export function pictureOf(name: string): Picture {
  const picture = ALL[name];
  if (!picture) throw new Error(`No picture called "${name}" in content/pictures.json`);
  return picture;
}
