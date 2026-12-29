import Link from "next/link";
import { formatJobDate } from "@/lib/format/date";
import {
  buildMonthGrid,
  eventsByDateKey,
  formatYearMonth,
  shiftYearMonth,
  toCalendarEvents,
  toDateKey,
  todayKey as businessTodayKey,
  type CalendarJobInput,
} from "@/lib/jobs/calendar";
import { statusBadgeClass } from "@/components/ui/status-badge";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MAX_VISIBLE = 3;

type Props = {
  jobs: CalendarJobInput[];
  /** e.g. `/dashboard/jobs` or `/dashboard/my-jobs` */
  hrefBase: string;
  year: number;
  month: number;
  /** Business-zone "today" for highlighting; defaults to real time. */
  todayKey?: string;
  /** Optional YYYY-MM-DD to mark when opened from Dispatch. */
  selectedDateKey?: string;
  /** Extra query without `?`, e.g. `client=<id>`, kept on month links. */
  extraQuery?: string;
};

export function JobsMonthCalendar({
  jobs,
  hrefBase,
  year,
  month,
  todayKey: todayKeyProp,
  selectedDateKey,
  extraQuery,
}: Props) {
  const { events, undated } = toCalendarEvents(jobs, formatJobDate);
  const byDay = eventsByDateKey(events);
  const cells = buildMonthGrid(year, month);
  const prev = shiftYearMonth(year, month, -1);
  const next = shiftYearMonth(year, month, 1);
  const todayKey = todayKeyProp ?? businessTodayKey();

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const hrefForMonth = (y: number, m: number) => {
    const params = new URLSearchParams({
      view: "calendar",
      month: formatYearMonth(y, m),
    });
    if (extraQuery) {
      const extra = new URLSearchParams(extraQuery);
      extra.forEach((value, key) => {
        if (key !== "view" && key !== "month") params.set(key, value);
      });
    }
    return `${hrefBase}?${params.toString()}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={hrefForMonth(prev.year, prev.month)}
          className="lp-link-quiet text-sm"
        >
          ← Prev
        </Link>
        <h3 className="text-sm font-semibold text-[var(--ink)] tabular-nums">
          {monthLabel}
        </h3>
        <Link
          href={hrefForMonth(next.year, next.month)}
          className="lp-link-quiet text-sm"
        >
          Next →
        </Link>
      </div>

      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="min-w-[36rem]">
          <div className="grid grid-cols-7 gap-px border border-[var(--line)] bg-[var(--line)] rounded-md overflow-hidden">
            {WEEKDAYS.map((d) => (
              <div
                key={d}
                className="lp-bar px-1.5 py-1.5 text-center text-[0.65rem] font-bold uppercase tracking-wide"
              >
                {d}
              </div>
            ))}
            {cells.map((cell, i) => {
              if (!cell) {
                return (
                  <div
                    key={`pad-${i}`}
                    className="min-h-[4.5rem] sm:min-h-[5.5rem] bg-[var(--surface-subtle)]"
                  />
                );
              }
              const key = toDateKey(cell);
              const dayEvents = byDay.get(key) ?? [];
              const visible = dayEvents.slice(0, MAX_VISIBLE);
              const overflow = dayEvents.length - visible.length;
              const isToday = key === todayKey;
              const isSelected = selectedDateKey === key;

              return (
                <div
                  key={key}
                  className={cn(
                    "min-h-[4.5rem] sm:min-h-[5.5rem] bg-[var(--surface)] p-1 flex flex-col gap-0.5",
                    (isToday || isSelected) &&
                      "ring-1 ring-inset ring-[color-mix(in_srgb,var(--primary)_45%,transparent)]",
                    isSelected &&
                      !isToday &&
                      "bg-[var(--surface-subtle)]"
                  )}
                >
                  <div
                    className={cn(
                      "text-[0.7rem] font-medium tabular-nums px-0.5",
                      isToday ? "text-[var(--primary)]" : "text-[var(--ink-3)]"
                    )}
                  >
                    <span className="sm:hidden">
                      {WEEKDAYS[cell.getDay()]} {cell.getDate()}
                    </span>
                    <span className="hidden sm:inline">{cell.getDate()}</span>
                  </div>
                  <div className="flex flex-col gap-0.5 min-w-0">
                    {visible.map((ev) => (
                      <Link
                        key={`${ev.id}-${key}`}
                        href={`${hrefBase}/${ev.id}`}
                        title={ev.titleAttr}
                        className={cn(
                          "lp-status block truncate text-[0.625rem] leading-tight px-1 py-0.5 hover:opacity-90",
                          statusBadgeClass(ev.status, "job")
                        )}
                      >
                        {ev.name}
                      </Link>
                    ))}
                    {overflow > 0 ? (
                      <span
                        className="px-0.5 app-table-meta text-[0.625rem]"
                        title={dayEvents
                          .slice(MAX_VISIBLE)
                          .map((e) =>
                            e.clientLabel ? `${e.name} · ${e.clientLabel}` : e.name
                          )
                          .join(", ")}
                      >
                        +{overflow} more
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {undated.length > 0 ? (
        <div className="border-t border-[var(--line)] pt-4 space-y-2">
          <p className="app-section-label">
            No start date
            <span className="lp-section-meta">({undated.length})</span>
          </p>
          <ul className="space-y-1.5">
            {undated.map((job) => (
              <li key={job.id}>
                <Link
                  href={`${hrefBase}/${job.id}`}
                  className="hover:underline"
                >
                  <TwoLineCell
                    primary={job.name}
                    secondary={job.clientLabel}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
