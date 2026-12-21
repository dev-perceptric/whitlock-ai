import Link from "next/link";
import { Fragment } from "react";
import { Icon, type IconName } from "./Icon";

/** The thin top bar with the page's place in the app. The last item is the current page. */
export function Crumbs({ items, right }: { items: { label: string; href?: string; icon?: IconName }[]; right?: React.ReactNode }) {
  return (
    <div className="crumbs">
      {items.map((c, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="sep">/</span>}
          {c.href && i < items.length - 1 ? (
            <Link href={c.href}>
              {c.icon && <Icon name={c.icon} size={15} />}
              {c.label}
            </Link>
          ) : (
            <span className="here">
              {c.icon && <Icon name={c.icon} size={15} />}
              {c.label}
            </span>
          )}
        </Fragment>
      ))}
      {right && <span style={{ marginLeft: "auto", fontSize: 13 }}>{right}</span>}
    </div>
  );
}
