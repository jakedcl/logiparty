"use client";

import { usePathname } from "next/navigation";
import {
  northlineSandboxReset,
  northlineSandboxSetDate,
  northlineSandboxShiftDay,
  northlineSandboxSwitchPersona,
} from "@/lib/actions/northline-sandbox";
import type { NorthlineSandboxPersona } from "@/lib/northline-sandbox/personas";

const REQUEST_ACCESS_URL = "https://logiparty.com/#request-access";

type Props = {
  nyDateKey: string;
  personas: readonly NorthlineSandboxPersona[];
  /** Extra positioning (portal mobile nav clearance). */
  positionClassName?: string;
};

export function NorthlineSandboxToolbarClient({
  nyDateKey,
  personas,
  positionClassName = "bottom-0",
}: Props) {
  const pathname = usePathname() ?? "/dashboard";
  const returnTo = pathname;

  return (
    <div
      className={`fixed inset-x-0 z-50 border-t border-neutral-200 bg-white/95 backdrop-blur-sm pb-[max(0.5rem,env(safe-area-inset-bottom))] no-print ${positionClassName}`}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-end gap-2 px-3 py-2 text-xs sm:gap-3 md:px-4">
        <details className="relative min-w-[8.5rem]">
          <summary className="cursor-pointer list-none rounded border border-neutral-300 px-2 py-1.5 font-semibold text-neutral-700 [&::-webkit-details-marker]:hidden">
            Switch role
          </summary>
          <div className="absolute bottom-full left-0 z-50 mb-1 max-w-xs rounded border border-neutral-200 bg-white p-2 shadow-md">
            {personas.map((p) => (
              <form key={p.id} action={northlineSandboxSwitchPersona}>
                <input type="hidden" name="persona" value={p.id} />
                <input type="hidden" name="returnTo" value={returnTo} />
                <button
                  type="submit"
                  className="block w-full rounded px-2 py-1.5 text-left text-sm text-neutral-800 hover:bg-neutral-100"
                >
                  {p.buttonLabel}
                </button>
              </form>
            ))}
          </div>
        </details>

        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 sm:flex-none">
          <span className="shrink-0 font-semibold text-neutral-600">
            <span className="hidden sm:inline">Simulated </span>day
          </span>
          <form action={northlineSandboxShiftDay}>
            <input type="hidden" name="delta" value="prev" />
            <button
              type="submit"
              className="rounded border border-neutral-300 px-2 py-1.5 text-neutral-700 hover:bg-neutral-50"
              aria-label="Previous simulated day"
            >
              ←
            </button>
          </form>
          <form action={northlineSandboxSetDate} className="flex min-w-0 items-center gap-1">
            <input
              type="date"
              name="date"
              defaultValue={nyDateKey}
              className="max-w-[9.5rem] rounded border border-neutral-300 px-1.5 py-1 text-sm sm:max-w-none sm:px-2"
            />
            <button
              type="submit"
              className="rounded border border-neutral-300 px-2 py-1.5 text-neutral-700 hover:bg-neutral-50"
            >
              Set
            </button>
          </form>
          <form action={northlineSandboxShiftDay}>
            <input type="hidden" name="delta" value="next" />
            <button
              type="submit"
              className="rounded border border-neutral-300 px-2 py-1.5 text-neutral-700 hover:bg-neutral-50"
              aria-label="Next simulated day"
            >
              →
            </button>
          </form>
        </div>

        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:ml-auto sm:w-auto">
          <a
            href={REQUEST_ACCESS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded border border-neutral-300 px-2 py-1.5 font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            Request access
          </a>
          <form action={northlineSandboxReset}>
            <button
              type="submit"
              className="rounded border border-red-300 px-2 py-1.5 font-semibold text-red-800 hover:bg-red-50"
            >
              Reset Northline
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}