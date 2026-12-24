import type { StaticImageData } from "next/image";

/** A photo that is already cropped and compressed. It loads when someone scrolls near it. */
export function Photo({ src, alt, className }: { src: StaticImageData; alt: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- already sized and compressed
  return <img src={src.src} width={src.width} height={src.height} alt={alt} className={className} loading="lazy" decoding="async" />;
}
