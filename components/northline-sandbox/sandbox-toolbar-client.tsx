"use client";

import { usePathname } from "next/navigation";
import {
  northlineSandboxReset,
  northlineSandboxSetDate,
  northlineSandboxShiftDay,
  northlineSandboxSwitchPersona,
} from "@/lib/actions/northline-sandbox";
import type { NorthlineSandboxPersona } from "@/lib/northline-sandbox/personas";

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
      className={`fixed inset-x-0 z-50 border-t border-neutral-200 bg-white/95 backdrop-blur-sm no-print ${positionClassName}`}
    >
      <div className="mx-auto flex max-w-3xl flex-wrap items-end gap-3 px-3 py-2 text-xs md:px-4">
        <details className="relative min-w-[9rem]">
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

        <div className="flex flex-wrap items-center gap-1">
          <span className="font-semibold text-neutral-600">Simulated day</span>
          <form action={northlineSandboxShiftDay}>
            <input type="hidden" name="delta" value="prev" />
            <button
              type="submit"
              className="rounded border border-neutral-300 px-2 py-1.5 text-neutral-700 hover:bg-neutral-50"
            >
              ← Prev
            </button>
          </form>
          <form action={northlineSandboxSetDate} className="flex items-center gap-1">
            <input
              type="date"
              name="date"
              defaultValue={nyDateKey}
              className="rounded border border-neutral-300 px-2 py-1 text-sm"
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
            >
              Next →
            </button>
          </form>
        </div>

        <form action={northlineSandboxReset} className="ml-auto">
          <button
            type="submit"
            className="rounded border border-red-300 px-2 py-1.5 font-semibold text-red-800 hover:bg-red-50"
          >
            Reset Northline
          </button>
        </form>
      </div>
    </div>
  );
}