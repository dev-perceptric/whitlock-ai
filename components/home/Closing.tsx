import court from "./drawings/court.svg";
import { GALLERY } from "./gallery";
import { Photo } from "./Photo";
import { onApp } from "@/lib/site";

/** The last part of every public page: one line and one button. */
export function Closing({ title }: { title: string }) {
  return (
    <section className="f-dark f-close">
      <div className="h-wrap">
        <Photo src={GALLERY.partner.src} alt={GALLERY.partner.alt} />
        <div>
          <Photo src={court} alt="" />
          <h2>{title}</h2>
          <a href={onApp("/signup")} className="h-btn f-pink">Start free trial</a>
        </div>
        <Photo src={GALLERY.associate.src} alt={GALLERY.associate.alt} />
      </div>
    </section>
  );
}
