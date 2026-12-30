import type { ReactNode } from "react";

/** Collapsed list under the main jobs list, e.g. Rejected or Cancelled. */
export function CollapsedJobs({
  label,
  count,
  children,
}: {
  label: string;
  count: number;
  children: ReactNode;
}) {
  if (count === 0) return null;
  return (
    <details className="group border-t border-[var(--line)] pt-5">
      <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="text-[var(--ink-3)] group-open:hidden" aria-hidden>
            +
          </span>
          <span
            className="hidden text-[var(--ink-3)] group-open:inline"
            aria-hidden
          >
            −
          </span>
          {label}
          <span className="lp-section-meta">({count})</span>
        </span>
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}
