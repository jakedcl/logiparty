"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";

type Props = {
  headline: string;
  tips: readonly string[];
};

export function NorthlinePublicDemoHintsClient({ headline, tips }: Props) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      if (detailsRef.current) detailsRef.current.open = mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <details
      ref={detailsRef}
      className="group border-b border-neutral-200 bg-neutral-50/90 text-sm"
      role="note"
      aria-label="Demo tour tips"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 md:px-4 md:py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 truncate font-medium text-neutral-900">
          {headline}
        </span>
        <span className="shrink-0 text-xs font-semibold text-neutral-600 group-open:hidden">
          Tour tips
        </span>
        <span className="hidden shrink-0 text-xs font-semibold text-neutral-600 group-open:inline">
          Hide
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-neutral-500 transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <ul className="space-y-1.5 border-t border-neutral-200/80 px-3 pb-3 pt-2 leading-relaxed text-neutral-700 md:px-4">
        {tips.map((tip) => (
          <li key={tip} className="flex gap-2">
            <span className="text-neutral-400" aria-hidden>
              ·
            </span>
            <span>{tip}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}