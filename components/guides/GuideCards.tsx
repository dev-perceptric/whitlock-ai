import { guideCard, type Guide } from "@/lib/guides";
import { BlogCard } from "./BlogCard";

/** A row of three articles under a heading. */
export function GuideCards({ title, guides }: { title: string; guides: Guide[] }) {
  return (
    <section className="h-wrap p-related">
      <h2>{title}</h2>
      <ul className="b-cards">{guides.map((g) => <BlogCard key={g.slug} card={guideCard(g)} />)}</ul>
    </section>
  );
}
