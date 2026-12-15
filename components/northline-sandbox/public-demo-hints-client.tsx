"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "logiparty:northline-public-demo-hints-dismissed";

export function NorthlinePublicDemoHintsClient() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === "1") return;
    } catch {
      /* private mode */
    }
    setVisible(true);
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  if (!visible) return null;

  return (
    <div
      className="border-b border-neutral-200 bg-neutral-50 px-3 py-3 text-sm text-neutral-800 sm:px-4"
      role="note"
      aria-label="Demo tips"
    >
      <div className="mx-auto flex max-w-3xl gap-3">
        <div className="min-w-0 flex-1 space-y-2 leading-relaxed">
          <p className="font-semibold text-neutral-900">You&apos;re in your own demo copy</p>
          <p className="text-neutral-700">
            This Northline workspace is yours for this visit. Explore freely — nothing
            here affects other visitors or a real customer site.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-neutral-700">
            <li>
              <span className="font-medium text-neutral-800">Switch role</span> in the bar
              at the bottom to see manager, warehouse, driver, or client views.
            </li>
            <li>
              <span className="font-medium text-neutral-800">Simulated day</span> jumps
              job statuses (draft → upcoming → ready) for the sample calendar.
            </li>
            <li>
              <span className="font-medium text-neutral-800">Reset Northline</span> wipes
              your copy and starts fresh sample data.
            </li>
            <li>
              Try opening a job (e.g. Waterfront Festival), reserved inventory, fleet
              assignments, notifications, or the client portal after switching to a
              client contact.
            </li>
          </ul>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 self-start rounded border border-neutral-300 px-2 py-1 text-xs font-semibold text-neutral-700 hover:bg-white"
          aria-label="Dismiss demo tips"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}