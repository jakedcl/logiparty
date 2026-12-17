import { cn } from "@/lib/utils";

/** White card shell with optional header row (Today’s dispatch, Needs attention, etc.). */
export function SurfaceCard({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[10px] border border-[var(--line)] bg-white shadow-[var(--shadow-xs)]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function SurfaceCardHeader({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[42px] flex-wrap items-center gap-2 border-b border-[var(--line)] px-4",
        className
      )}
    >
      {children}
    </div>
  );
}