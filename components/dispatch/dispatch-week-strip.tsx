import Link from "next/link";
import { formatShortWeekdayDate } from "@/lib/format/date";
import { startOfBusinessDay } from "@/lib/jobs/dispatch";
import {
  jobsCalendarDayHref,
  jobsCalendarMonthHref,
  loadDispatchWeek,
} from "@/lib/jobs/dispatch-week";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { cn } from "@/lib/utils";

function countLine(loadInCount: number, loadOutCount: number): string {
  if (loadInCount === 0 && loadOutCount === 0) return "—";
  const parts: string[] = [];
  if (loadInCount > 0) {
    parts.push(loadInCount === 1 ? "1 in" : `${loadInCount} in`);
  }
  if (loadOutCount > 0) {
    parts.push(loadOutCount === 1 ? "1 out" : `${loadOutCount} out`);
  }
  return parts.join(" · ");
}

function dayAriaLabel(
  dayKey: string,
  loadInCount: number,
  loadOutCount: number,
  timeZone: string
): string {
  const label = formatShortWeekdayDate(startOfBusinessDay(dayKey, timeZone), timeZone);
  const ins =
    loadInCount === 1 ? "1 load-in" : `${loadInCount} load-ins`;
  const outs =
    loadOutCount === 1 ? "1 load-out" : `${loadOutCount} load-outs`;
  return `${label}: ${ins}, ${outs}. Open Jobs calendar.`;
}

export async function DispatchWeekStrip() {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const now = await getEffectiveNow();
  const { todayKey, days } = await loadDispatchWeek(session.user.orgId, now);

  return (
    <section className="space-y-2" aria-label="This week">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="app-section-label">This week</h2>
        <Link
          href={jobsCalendarMonthHref(todayKey)}
          className="lp-link-quiet text-sm"
        >
          Jobs calendar
        </Link>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ol className="grid min-w-[36rem] grid-cols-7 gap-px overflow-hidden rounded-md border border-[var(--line)] bg-[var(--line)]">
          {days.map((day) => {
            const isToday = day.dayKey === todayKey;
            const date = startOfBusinessDay(day.dayKey, timeZone);
            const weekday = date.toLocaleDateString("en-US", {
              timeZone,
              weekday: "short",
            });
            const dayNum = date.toLocaleDateString("en-US", {
              timeZone,
              day: "numeric",
            });
            return (
              <li key={day.dayKey} className="min-w-0 bg-[var(--surface)]">
                <Link
                  href={jobsCalendarDayHref(day.dayKey)}
                  aria-label={dayAriaLabel(
                    day.dayKey,
                    day.loadInCount,
                    day.loadOutCount,
                    timeZone
                  )}
                  className={cn(
                    "flex min-h-[4.25rem] flex-col gap-0.5 px-1.5 py-1.5 hover:bg-[var(--surface-subtle)]",
                    isToday &&
                      "ring-1 ring-inset ring-[color-mix(in_srgb,var(--primary)_45%,transparent)]"
                  )}
                >
                  <span
                    className={cn(
                      "text-[0.7rem] font-medium tabular-nums",
                      isToday ? "text-[var(--primary)]" : "text-[var(--ink-3)]"
                    )}
                  >
                    {weekday} {dayNum}
                  </span>
                  <span className="text-[13px] leading-snug text-[var(--ink)]">
                    {countLine(day.loadInCount, day.loadOutCount)}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
