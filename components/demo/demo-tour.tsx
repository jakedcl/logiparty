"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { DemoScreen } from "@/components/demo/demo-screens";
import { MarketingHeader } from "@/components/marketing/marketing-header";
import { Button } from "@/components/ui/button";
import { DEMO_STEPS, type DemoPopupPlacement } from "@/lib/demo/steps";

type Rect = { top: number; left: number; width: number; height: number };

const PAD = 6;
const POPUP_W = 300;
const GAP = 12;

function measureHighlight(key: string): Rect | null {
  const nodes = document.querySelectorAll(
    `[data-demo-hl="${key}"]`
  ) as NodeListOf<HTMLElement>;
  // Prefer a visible target (sidebar brand is hidden on mobile).
  let el: HTMLElement | null = null;
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      el = node;
      break;
    }
  }
  if (!el) return null;
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "auto" });
  const r = el.getBoundingClientRect();
  return {
    top: r.top - PAD,
    left: r.left - PAD,
    width: r.width + PAD * 2,
    height: r.height + PAD * 2,
  };
}

function popupStyle(
  rect: Rect,
  placement: DemoPopupPlacement = "bottom",
  height = 200
): React.CSSProperties {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(POPUP_W, vw - 24);
  const maxLeft = Math.max(12, vw - width - 12);
  const maxTop = Math.max(12, vh - height - 12);
  const clampTop = (top: number) => Math.max(12, Math.min(top, maxTop));

  if (placement === "right") {
    return {
      top: clampTop(rect.top),
      left: Math.min(rect.left + rect.width + GAP, maxLeft),
      width,
    };
  }
  if (placement === "left") {
    return {
      top: clampTop(rect.top),
      left: Math.max(12, rect.left - width - GAP),
      width,
    };
  }
  if (placement === "top") {
    return {
      top: clampTop(rect.top - GAP - height),
      left: Math.min(
        Math.max(12, rect.left + rect.width / 2 - width / 2),
        maxLeft
      ),
      width,
    };
  }
  // bottom
  return {
    top: clampTop(rect.top + rect.height + GAP),
    left: Math.min(
      Math.max(12, rect.left + rect.width / 2 - width / 2),
      maxLeft
    ),
    width,
  };
}

/** Caret faces the highlighted UI (opposite of placement). */
function caretClass(placement: DemoPopupPlacement = "bottom"): string {
  switch (placement) {
    case "right":
      return "demo-caret demo-caret-left";
    case "left":
      return "demo-caret demo-caret-right";
    case "top":
      return "demo-caret demo-caret-bottom";
    default:
      return "demo-caret demo-caret-top";
  }
}

export function DemoTour() {
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [popupHeight, setPopupHeight] = useState(200);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [rect, setRect] = useState<Rect | null>(null);
  const step = DEMO_STEPS[index];
  const isFirst = index === 0;
  const isLast = index === DEMO_STEPS.length - 1;

  const next = useCallback(() => {
    if (isLast) {
      setFinished(true);
      return;
    }
    setIndex((i) => Math.min(i + 1, DEMO_STEPS.length - 1));
  }, [isLast]);

  const prev = useCallback(() => {
    setFinished(false);
    setIndex((i) => Math.max(i - 1, 0));
  }, []);

  const refresh = useCallback(() => {
    if (finished) {
      setRect(null);
      return;
    }
    const key = DEMO_STEPS[index]?.highlight;
    if (!key) {
      setRect(null);
      return;
    }
    // Screen swap needs paint before measure
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setRect(measureHighlight(key));
      });
    });
  }, [finished, index]);

  useLayoutEffect(() => {
    refresh();
  }, [refresh, step.screen]);

  useEffect(() => {
    window.addEventListener("resize", refresh);
    return () => window.removeEventListener("resize", refresh);
  }, [refresh]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
      if (e.key === "Escape") {
        e.preventDefault();
        router.push("/");
        return;
      }
      const target = e.target instanceof HTMLElement ? e.target : null;
      // Preserve native keyboard activation, typing, and tab controls.
      // In particular, Enter on Exit or Request access must follow that link.
      if (finished || target?.closest("a, button, input, textarea, select, [contenteditable], [role=tab]")) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finished, next, prev, router]);

  const popupVisible = rect !== null;
  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup || finished) return;
    const measure = () => setPopupHeight(Math.ceil(popup.getBoundingClientRect().height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(popup);
    return () => observer.disconnect();
  }, [popupVisible, finished]);
  useEffect(() => {
    if (popupVisible || finished) headingRef.current?.focus({ preventScroll: true });
  }, [index, finished, popupVisible]);

  return (
    <div className="lp-app flex min-h-0 flex-1 flex-col">
      <MarketingHeader showSiteChrome={false} className="relative z-50 shrink-0">
        <span className="m-nav-link hidden sm:inline">
          Northline sample data · not your org
        </span>
        {!finished ? (
          <span className="m-nav-link tabular-nums">
            {index + 1}/{DEMO_STEPS.length}
          </span>
        ) : null}
        <Link href="/#request" className="m-nav-link-strong">
          Request access
        </Link>
        <Link href="/" className="m-nav-link">
          Exit
        </Link>
      </MarketingHeader>

      <div className="relative min-h-0 flex-1">
        <div className="absolute inset-0 overflow-hidden">
          <DemoScreen screen={finished ? "dashboard" : step.screen} />
        </div>

        {/* Spotlight hole — giant box-shadow dims everything else */}
        {rect && !finished ? (
          <div
            aria-hidden
            className="demo-spotlight pointer-events-none fixed z-30 rounded-sm transition-[top,left,width,height] duration-300 ease-out"
            style={{
              top: rect.top,
              left: rect.left,
              width: Math.max(rect.width, 8),
              height: Math.max(rect.height, 8),
            }}
          />
        ) : null}

        {finished ? (
          <div
            className="fixed inset-0 z-30 bg-[var(--foreground)]/55"
            aria-hidden
          />
        ) : null}

        {/* In-app popup anchored to the highlight */}
        {!finished && rect ? (
          <div
            ref={popupRef}
            role="dialog"
            aria-labelledby="demo-pop-title"
            aria-describedby="demo-pop-body"
            className="demo-popup lp-surface fixed z-40 p-4 transition-[top,left] duration-300 ease-out"
            style={popupStyle(rect, step.placement, popupHeight)}
          >
            <span className={caretClass(step.placement)} aria-hidden />
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--subtle)]">
              {index + 1} of {DEMO_STEPS.length}
            </p>
            <h2
              id="demo-pop-title"
              ref={headingRef}
              tabIndex={-1}
              className="mt-1.5 text-sm font-semibold tracking-tight"
            >
              {step.title}
            </h2>
            <p id="demo-pop-body" className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
              {step.body}
            </p>
            <div className="mt-3.5 flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={prev}
                disabled={isFirst}
                className="gap-1"
              >
                <span aria-hidden>←</span> Back
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={next}
                className="gap-1"
              >
                {isLast ? (
                  "Finish"
                ) : (
                  <>
                    Next <span aria-hidden>→</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : null}

        {finished ? (
          <div
            role="dialog"
            aria-labelledby="demo-done-title"
            className="lp-surface fixed left-1/2 top-1/2 z-40 w-[min(92vw,360px)] -translate-x-1/2 -translate-y-1/2 p-6 text-center"
          >
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--primary)]">
              Your team · Your clients · One workspace
            </p>
            <h2
              id="demo-done-title"
              ref={headingRef}
              tabIndex={-1}
              className="mt-3 text-lg font-semibold tracking-tight"
            >
              See how it fits your operation
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              You’ve seen the sample workspace. Tell us about your jobs, clients, and team to discuss early access.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFinished(false);
                  setIndex(0);
                }}
              >
                Replay
              </Button>
              <Button asChild size="sm">
                <Link href="/#request">Request access</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
