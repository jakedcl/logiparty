"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  PUBLIC_DEMO_TOUR_DISMISSED_KEY,
  PUBLIC_DEMO_TOUR_PROGRESS_KEY,
  tourHrefMatches,
  type PublicDemoTourProgress,
  type PublicDemoTourStep,
} from "@/lib/demo/public-tour";

type Props = {
  headline: string;
  steps: readonly PublicDemoTourStep[];
};

function readProgress(): PublicDemoTourProgress {
  try {
    const raw = window.localStorage.getItem(PUBLIC_DEMO_TOUR_PROGRESS_KEY);
    if (!raw) return { active: false, step: 0, done: false };
    const parsed = JSON.parse(raw) as Partial<PublicDemoTourProgress>;
    return {
      active: Boolean(parsed.active),
      step: Number.isFinite(parsed.step) ? Number(parsed.step) : 0,
      done: Boolean(parsed.done),
    };
  } catch {
    return { active: false, step: 0, done: false };
  }
}

function writeProgress(progress: PublicDemoTourProgress) {
  try {
    window.localStorage.setItem(
      PUBLIC_DEMO_TOUR_PROGRESS_KEY,
      JSON.stringify(progress)
    );
    window.sessionStorage.setItem(
      PUBLIC_DEMO_TOUR_PROGRESS_KEY,
      JSON.stringify(progress)
    );
  } catch {
    /* ignore */
  }
}

function highlightTarget(key: string | undefined) {
  document
    .querySelectorAll(".lp-demo-tour-target")
    .forEach((node) => node.classList.remove("lp-demo-tour-target"));
  if (!key) return;
  const nodes = document.querySelectorAll(`[data-demo-tour="${key}"]`);
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      node.classList.add("lp-demo-tour-target");
      node.scrollIntoView({ block: "nearest", inline: "nearest" });
      break;
    }
  }
}

/** Demo tour strip plus a non-blocking 3-stop callout. */
export function NorthlinePublicDemoHintsClient({ headline, steps }: Props) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ? `?${searchParams.toString()}` : "";
  const [dismissed, setDismissed] = useState(true);
  const [progress, setProgress] = useState<PublicDemoTourProgress>({
    active: false,
    step: 0,
    done: false,
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setDismissed(
        window.localStorage.getItem(PUBLIC_DEMO_TOUR_DISMISSED_KEY) === "1"
      );
    } catch {
      setDismissed(false);
    }
    setProgress(readProgress());
    setReady(true);
  }, []);

  const persist = useCallback((next: PublicDemoTourProgress) => {
    setProgress(next);
    writeProgress(next);
  }, []);

  const dismissStrip = useCallback(() => {
    setDismissed(true);
    persist({ active: false, step: progress.step, done: progress.done });
    try {
      window.localStorage.setItem(PUBLIC_DEMO_TOUR_DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
  }, [persist, progress.done, progress.step]);

  const goToStep = useCallback(
    (stepIndex: number) => {
      const clamped = Math.max(0, Math.min(stepIndex, steps.length - 1));
      persist({ active: true, step: clamped, done: false });
      const href = steps[clamped]?.href;
      if (href) router.push(href);
    },
    [persist, router, steps]
  );

  const startTour = useCallback(() => {
    setDismissed(false);
    try {
      window.localStorage.removeItem(PUBLIC_DEMO_TOUR_DISMISSED_KEY);
    } catch {
      /* ignore */
    }
    goToStep(0);
  }, [goToStep]);

  const closeTour = useCallback(() => {
    persist({ active: false, step: progress.step, done: progress.done });
  }, [persist, progress.done, progress.step]);

  const finishTour = useCallback(() => {
    persist({ active: false, step: steps.length - 1, done: true });
  }, [persist, steps.length]);

  const step = steps[progress.step] ?? steps[0];
  const onStepPage = step
    ? tourHrefMatches(step.href, pathname, search)
    : false;

  useEffect(() => {
    if (!ready || !progress.active) {
      highlightTarget(undefined);
      return;
    }
    highlightTarget(onStepPage ? step?.target : undefined);
    return () => highlightTarget(undefined);
  }, [onStepPage, progress.active, ready, step?.target, pathname, search]);

  const stepLabel = useMemo(
    () => `Step ${Math.min(progress.step + 1, steps.length)} of ${steps.length}`,
    [progress.step, steps.length]
  );

  if (!ready) return null;

  return (
    <>
      {dismissed ? null : (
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
            {steps.length} stops
          </span>
          <button
            type="button"
            className="shrink-0 font-medium text-[var(--primary)] hover:underline"
            onClick={startTour}
          >
            {progress.done ? "Replay tour →" : "Start tour →"}
          </button>
          <button
            type="button"
            className="shrink-0 rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--hover)]"
            onClick={dismissStrip}
            aria-label="Dismiss demo tour"
          >
            <X className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>
      )}

      {progress.active && step ? (
        <div
          className={`lp-demo-tour-callout no-print pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-3 md:inset-x-auto md:right-6 md:justify-end md:px-0 ${
            pathname.startsWith("/portal") ? "lp-demo-tour-callout-portal" : ""
          }`}
          role="dialog"
          aria-modal="false"
          aria-labelledby="lp-demo-tour-title"
        >
          <div className="pointer-events-auto w-full max-w-md rounded-t-xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[var(--shadow-md)] md:w-[20.5rem] md:rounded-lg">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-3)]">
                {stepLabel}
              </p>
              <button
                type="button"
                className="rounded-md p-1 text-[var(--ink-3)] hover:bg-[var(--hover)]"
                onClick={closeTour}
                aria-label="Close tour"
              >
                <X className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </div>
            <h2
              id="lp-demo-tour-title"
              className="mt-1 text-sm font-semibold text-[var(--ink)]"
            >
              {step.title}
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-2)]">
              {onStepPage
                ? step.body
                : "This stop is on another page. Continue to open it, or keep using the app."}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                className="lp-btn-quiet rounded-md px-2.5 py-1 text-xs"
                onClick={() => goToStep(progress.step - 1)}
                disabled={progress.step === 0}
              >
                Back
              </button>
              {progress.step >= steps.length - 1 ? (
                <button
                  type="button"
                  className="lp-btn rounded-md px-2.5 py-1 text-xs"
                  onClick={finishTour}
                >
                  Done
                </button>
              ) : (
                <button
                  type="button"
                  className="lp-btn rounded-md px-2.5 py-1 text-xs"
                  onClick={() => goToStep(progress.step + 1)}
                >
                  Next
                </button>
              )}
              {!onStepPage ? (
                <button
                  type="button"
                  className="ml-auto text-xs font-medium text-[var(--primary)] hover:underline"
                  onClick={() => goToStep(progress.step)}
                >
                  Open stop
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
