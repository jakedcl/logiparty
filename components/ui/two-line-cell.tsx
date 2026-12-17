import { cn } from "@/lib/utils";

type Props = {
  primary: React.ReactNode;
  secondary?: React.ReactNode;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
};

/** Primary + muted secondary line for tables and mobile cards. */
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
            "mt-0.5 line-clamp-2 text-xs leading-snug text-[var(--ink-3)]",
            secondaryClassName
          )}
        >
          {secondary}
        </div>
      ) : null}
    </div>
  );
}