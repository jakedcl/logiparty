import { cn } from "@/lib/utils";

export function UnassignedBadge({ className }: { className?: string }) {
  return (
    <span className={cn("lp-status lp-status-draft", className)}>
      Unassigned
    </span>
  );
}