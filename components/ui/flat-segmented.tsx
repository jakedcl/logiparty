"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

type Segment = {
  id: string;
  label: string;
  href?: string;
};

/** Compact flat segmented control (track uses --surface-subtle). */
export function FlatSegmented({
  segments,
  value,
  onChange,
  ariaLabel = "Sections",
  className,
}: {
  segments: readonly Segment[];
  value: string;
  onChange?: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex rounded-md bg-[var(--surface-subtle)] p-0.5",
        className
      )}
      role="tablist"
      aria-label={ariaLabel}
    >
      {segments.map((seg) => {
        const selected = seg.id === value;
        const itemClass = cn(
          "rounded-[5px] px-2.5 py-0.5 text-xs font-medium transition-colors",
          selected
            ? "bg-white text-[var(--ink)] shadow-[var(--shadow-xs)]"
            : "text-[var(--ink-2)] hover:text-[var(--ink)]"
        );
        if (seg.href) {
          return (
            <Link
              key={seg.id}
              href={seg.href}
              role="tab"
              aria-selected={selected}
              className={itemClass}
            >
              {seg.label}
            </Link>
          );
        }
        return (
          <button
            key={seg.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={itemClass}
            onClick={() => onChange?.(seg.id)}
          >
            {seg.label}
          </button>
        );
      })}
    </div>
  );
}