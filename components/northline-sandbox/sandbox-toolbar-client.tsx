"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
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
  currentEmail?: string | null;
};

function formatDemoDay(dateKey: string, short = false): string {
  const d = new Date(`${dateKey}T12:00:00`);
  if (short) {
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function shortRoleLabel(persona: NorthlineSandboxPersona): string {
  const dash = persona.buttonLabel.indexOf("—");
  if (dash > 0) return persona.buttonLabel.slice(dash + 2).trim();
  return persona.buttonLabel;
}

function PersonaForms({
  personas,
  returnTo,
  onSelect,
}: {
  personas: readonly NorthlineSandboxPersona[];
  returnTo: string;
  onSelect?: () => void;
}) {
  return (
    <ul className="space-y-1">
      {personas.map((p) => (
        <li key={p.id}>
          <form action={northlineSandboxSwitchPersona}>
            <input type="hidden" name="persona" value={p.id} />
            <input type="hidden" name="returnTo" value={returnTo} />
            <button
              type="submit"
              onClick={onSelect}
              className="w-full rounded-md px-2 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--hover)]"
            >
              {p.buttonLabel}
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}

export function NorthlineSandboxToolbarClient({
  nyDateKey,
  personas,
  currentEmail,
}: Props) {
  const pathname = usePathname() ?? "/dashboard";
  const returnTo = pathname;
  const [sheetOpen, setSheetOpen] = useState(false);
  const activePersona =
    personas.find((p) => p.email === currentEmail) ?? personas[0];
  const mobileRole = activePersona ? shortRoleLabel(activePersona) : "Role";

  return (
    <>
      <div
        className="lp-demo-bar no-print pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-3"
        aria-label="Demo controls"
      >
        <div className="pointer-events-auto flex h-11 max-w-full items-center gap-1 rounded-[10px] bg-[#101828] px-2 text-[12.5px] text-white shadow-[0_8px_20px_-4px_rgba(16,24,40,.28),0_2px_6px_rgba(16,24,40,.12)] md:h-10 md:px-3">
          <span className="flex shrink-0 items-center gap-1.5 pr-2 text-[#D0D5DD]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F16A4B]" aria-hidden />
            Demo
          </span>

          <span className="hidden h-5 w-px bg-white/15 md:block" aria-hidden />

          <details className="relative hidden md:block">
            <summary className="flex h-7 cursor-pointer list-none items-center gap-1.5 rounded-md bg-white/10 px-2.5 [&::-webkit-details-marker]:hidden">
              Switch role
              <ChevronRight className="h-3.5 w-3.5 rotate-90 opacity-70" strokeWidth={1.6} />
            </summary>
            <div className="absolute bottom-full left-0 z-50 mb-2 min-w-[12rem] rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1 shadow-[var(--shadow-md)]">
              <PersonaForms personas={personas} returnTo={returnTo} />
            </div>
          </details>

          <span className="hidden h-5 w-px bg-white/15 md:block" aria-hidden />

          <div className="hidden items-center gap-0.5 md:flex">
            <form action={northlineSandboxShiftDay}>
              <input type="hidden" name="delta" value="prev" />
              <button
                type="submit"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#D0D5DD] hover:bg-white/10"
                aria-label="Previous simulated day"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </form>
            <span className="max-w-[11rem] truncate px-1 text-white tabular-nums">
              Simulated day · {formatDemoDay(nyDateKey)}
            </span>
            <form action={northlineSandboxShiftDay}>
              <input type="hidden" name="delta" value="next" />
              <button
                type="submit"
                className="flex h-7 w-7 items-center justify-center rounded-md text-[#D0D5DD] hover:bg-white/10"
                aria-label="Next simulated day"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.6} />
              </button>
            </form>
          </div>

          <div className="flex items-center gap-1 md:hidden">
            <details className="relative">
              <summary className="flex h-8 max-w-[7.5rem] cursor-pointer list-none items-center gap-1 truncate rounded-md bg-white/10 px-2 [&::-webkit-details-marker]:hidden">
                <span className="truncate">{mobileRole}</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 rotate-90 opacity-70" strokeWidth={1.6} />
              </summary>
              <div className="absolute bottom-full left-0 z-50 mb-2 min-w-[12rem] rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1 shadow-[var(--shadow-md)]">
                <PersonaForms personas={personas} returnTo={returnTo} />
              </div>
            </details>
            <span className="flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 tabular-nums text-[#E4E7EC]">
              <Calendar className="h-3.5 w-3.5 shrink-0 opacity-80" strokeWidth={1.6} aria-hidden />
              {formatDemoDay(nyDateKey, true)}
            </span>
          </div>

          <span className="hidden h-5 w-px bg-white/15 md:block" aria-hidden />

          <a
            href={REQUEST_ACCESS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-7 items-center rounded-md px-2.5 hover:bg-white/10 md:flex"
          >
            Request access
          </a>

          <form action={northlineSandboxReset} className="hidden md:block">
            <button
              type="submit"
              className="h-7 rounded-md px-2.5 text-[#FDA29B] hover:bg-white/10"
            >
              Reset Northline
            </button>
          </form>

          <button
            type="button"
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 md:hidden"
            aria-label="Demo controls"
            onClick={() => setSheetOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.6} />
          </button>
        </div>
      </div>

      <BottomSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        title="Demo controls"
      >
        <div className="space-y-4 text-sm">
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[var(--ink-3)]">
              Switch role
            </p>
            <PersonaForms
              personas={personas}
              returnTo={returnTo}
              onSelect={() => setSheetOpen(false)}
            />
          </div>
          <div className="rounded-lg border border-[var(--line)] p-3">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[var(--ink-3)]">
              Simulated day
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <form action={northlineSandboxShiftDay}>
                <input type="hidden" name="delta" value="prev" />
                <button
                  type="submit"
                  className="lp-btn-quiet rounded-md px-2 py-1 text-xs"
                >
                  ← Prev
                </button>
              </form>
              <form action={northlineSandboxSetDate} className="flex flex-1 items-center gap-2">
                <input
                  type="date"
                  name="date"
                  defaultValue={nyDateKey}
                  className="app-input min-w-0 flex-1 text-sm"
                />
                <button type="submit" className="lp-btn-quiet rounded-md px-2 py-1 text-xs">
                  Set
                </button>
              </form>
              <form action={northlineSandboxShiftDay}>
                <input type="hidden" name="delta" value="next" />
                <button
                  type="submit"
                  className="lp-btn-quiet rounded-md px-2 py-1 text-xs"
                >
                  Next →
                </button>
              </form>
            </div>
          </div>
          <a
            href={REQUEST_ACCESS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="block rounded-md border border-[var(--line)] px-3 py-2 text-center font-medium text-[var(--ink)]"
          >
            Request access
          </a>
          <form action={northlineSandboxReset}>
            <button
              type="submit"
              className="w-full rounded-md border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 font-medium text-[#B42318]"
            >
              Reset Northline
            </button>
          </form>
        </div>
      </BottomSheet>
    </>
  );
}