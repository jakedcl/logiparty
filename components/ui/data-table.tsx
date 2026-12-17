import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type DataTableColumn<T> = {
  id: string;
  header: React.ReactNode;
  headerClassName?: string;
  cellClassName?: string;
  align?: "left" | "right" | "center";
  /** Hide on stacked mobile cards (still shown in optional mobile render). */
  hideOnDesktop?: boolean;
  className?: string;
  render: (row: T) => React.ReactNode;
};

export type MobileCardContent = {
  topStart?: React.ReactNode;
  topEnd?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  footer?: React.ReactNode;
  href?: string;
};

type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  emptyMessage?: React.ReactNode;
  /** Custom mobile card per row; default stacks visible columns. */
  mobileCard?: (row: T) => MobileCardContent;
  rowHref?: (row: T) => string | undefined;
  className?: string;
  tableClassName?: string;
  mobileClassName?: string;
};

function alignClass(align?: "left" | "right" | "center") {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return "text-left";
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage = "No rows.",
  mobileCard,
  rowHref,
  className,
  tableClassName,
  mobileClassName,
}: DataTableProps<T>) {
  const desktopColumns = columns.filter((c) => !c.hideOnDesktop);

  if (rows.length === 0) {
    return (
      <p className="px-4 py-6 text-sm text-[var(--ink-3)]" role="status">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div className={cn("lp-data-table", className)}>
      <div className="lp-data-table-desktop overflow-x-auto">
        <table className={cn("lp-table w-full min-w-0", tableClassName)}>
          <thead>
            <tr>
              {desktopColumns.map((col) => (
                <th
                  key={col.id}
                  className={cn(
                    alignClass(col.align),
                    col.headerClassName,
                    col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={getRowKey(row)}>
                {desktopColumns.map((col) => (
                  <td
                    key={col.id}
                    className={cn(
                      alignClass(col.align),
                      col.cellClassName,
                      col.className
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={cn("lp-data-table-mobile", mobileClassName)}>
        {rows.map((row) => {
          const card = mobileCard?.(row);
          const href = card?.href ?? rowHref?.(row);
          const content = card ? (
            <>
              {(card.topStart || card.topEnd) && (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">{card.topStart}</div>
                  <div className="shrink-0 text-xs text-[var(--ink-3)]">
                    {card.topEnd}
                  </div>
                </div>
              )}
              <div className="mt-1 font-medium text-[13.5px] leading-snug text-[var(--ink)]">
                {card.title}
              </div>
              {card.subtitle ? (
                <div className="mt-0.5 text-xs leading-snug text-[var(--ink-3)]">
                  {card.subtitle}
                </div>
              ) : null}
              {card.footer ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {card.footer}
                </div>
              ) : null}
            </>
          ) : (
            <div className="space-y-1">
              {columns.map((col) => (
                <div key={col.id} className="text-sm">
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--ink-3)]">
                    {col.header}
                  </span>
                  <div className="mt-0.5">{col.render(row)}</div>
                </div>
              ))}
            </div>
          );

          const inner = (
            <>
              <div className="min-w-0 flex-1">{content}</div>
              {href ? (
                <ChevronRight
                  className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-3)]"
                  aria-hidden
                />
              ) : null}
            </>
          );

          const cardClass =
            "flex gap-2 rounded-lg border border-[var(--line)] bg-white px-3.5 py-3 shadow-[var(--shadow-xs)]";

          if (href) {
            return (
              <li key={getRowKey(row)}>
                <Link href={href} className={cn(cardClass, "hover:bg-[#fafbfc]")}>
                  {inner}
                </Link>
              </li>
            );
          }
          return (
            <li key={getRowKey(row)} className={cardClass}>
              {inner}
            </li>
          );
        })}
      </ul>
    </div>
  );
}