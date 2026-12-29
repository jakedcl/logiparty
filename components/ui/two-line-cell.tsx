import { cn } from "@/lib/utils";

type Props = {
  primary: React.ReactNode;
  secondary?: React.ReactNode;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
};

/**
 * Stacked cell for dense lists: primary `--ink`, secondary `app-table-meta`
 * (`--ink-3`, max 2 lines). Use in every `DataTable` name/title column.
 */
export function TwoLineCell({
  primary,
  secondary,
  className,
  primaryClassName,
  secondaryClassName,
}: Props) {
  return (
    <div className={cn("min-w-0", className)}>
      <div
        className={cn(
          "text-[13.5px] font-medium leading-[1.25] text-[var(--ink)]",
          primaryClassName
        )}
      >
        {primary}
      </div>
      {secondary ? (
        <div
          className={cn(
            "app-table-meta mt-0.5 line-clamp-2",
            secondaryClassName
          )}
        >
          {secondary}
        </div>
      ) : null}
    </div>
  );
}
