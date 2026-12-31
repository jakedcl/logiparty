import { cn } from "@/lib/utils";

/**
 * Flat list: rows on a hairline, no card around them and no card per row.
 * Same markup on desktop and phone. Red is only for something to fix.
 */
export function PlainRows({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"ul">) {
  return <ul className={cn("lp-rows", className)} {...props} />;
}

type RowProps = {
  /** Fixed-width first column, such as a time. */
  lead?: React.ReactNode;
  title: React.ReactNode;
  detail?: React.ReactNode;
  /** Right side on desktop, under the detail on phones. */
  aside?: React.ReactNode;
  /** Button at the end of the row. Pass null to keep the column empty but aligned. */
  action?: React.ReactNode;
  /** Something wrong with this row, with the button that fixes it. */
  children?: React.ReactNode;
};

export function PlainRow({
  lead,
  title,
  detail,
  aside,
  action,
  children,
}: RowProps) {
  return (
    <li className="lp-row">
      {lead ? <div className="lp-row-lead">{lead}</div> : null}
      <div className="lp-row-main">
        <div className="lp-row-text">
          <div className="lp-row-title">{title}</div>
          {detail ? <div className="lp-row-detail">{detail}</div> : null}
          {children}
        </div>
        {aside ? <div className="lp-row-aside">{aside}</div> : null}
      </div>
      {action !== undefined ? (
        <div className="lp-row-action">{action}</div>
      ) : null}
    </li>
  );
}
