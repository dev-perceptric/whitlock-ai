import { ArrowUpRight } from "lucide-react";
import { TRIAL_DAYS } from "@/lib/plans";
import { onApp } from "@/lib/site";
import court from "./drawings/court.svg";
import { Photo } from "./Photo";

/** The last part of every public page: an invitation and one button. */
export function Closing({ title }: { title: string }) {
  return (
    <section className="f-dark f-close">
      <div className="h-wrap">
        <Photo src={court} alt="" />
        <h2>{title}</h2>
        <p>Begin with a single matter and judge the results for yourself. The trial lasts {TRIAL_DAYS} days, and no credit card is required.</p>
        <a href={onApp("/signup")} className="h-btn f-light">Start free trial<ArrowUpRight size={15} aria-hidden /></a>
      </div>
    </section>
  );
}
