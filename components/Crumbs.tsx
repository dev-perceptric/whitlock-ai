import { Fragment } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";

/** The pages above this one. The arrow goes one step back. The page's own name is its heading, so it isn't said twice. */
export function Crumbs({ path }: { path: { href: string; label: string }[] }) {
  return (
    <nav className="crumb" aria-label="Breadcrumb">
      <Link href={path[path.length - 1].href} className="back" aria-label="Back">
        <ArrowLeft size={17} />
      </Link>
      {path.map((p, i) => (
        <Fragment key={p.href}>
          {i > 0 && <ChevronRight size={14} />}
          <Link href={p.href}>{p.label}</Link>
        </Fragment>
      ))}
    </nav>
  );
}
