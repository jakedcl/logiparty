"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "lp-demo-tour-dismissed";

type Props = {
  headline: string;
};

/** One-line dismissible demo tour strip (36px desktop / 34px mobile). */
export function NorthlinePublicDemoHintsClient({ headline }: Props) {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  if (dismissed) return null;

  return (
    <div
      className="lp-demo-tour-strip mb-4 flex h-[34px] items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--ink-2)] shadow-[var(--shadow-xs)] md:h-9 md:px-3.5"
      role="note"
      aria-label="Demo tour"
    >
      <span className="hidden shrink-0 rounded bg-[var(--tenant-soft,#EEF2F7)] px-1.5 py-px text-[11px] font-semibold text-[var(--primary)] md:inline">
        Demo tour
      </span>
      <span className="min-w-0 flex-1 truncate">
        <span className="font-medium text-[var(--ink)]">{headline}</span>
      </span>
      <span className="hidden text-[var(--ink-3)] md:inline" aria-hidden>
        ·
      </span>
      <span className="hidden shrink-0 text-[var(--ink-3)] md:inline">
        3 stops
      </span>
      <Link
        href="/dashboard/help"
        className="shrink-0 font-medium text-[var(--primary)] hover:underline"
      >
        Start tour →
      </Link>
      <button
        type="button"
        className="shrink-0 rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--hover)]"
        onClick={dismiss}
        aria-label="Dismiss demo tour"
      >
        <X className="h-4 w-4" strokeWidth={1.6} />
      </button>
    </div>
  );
}