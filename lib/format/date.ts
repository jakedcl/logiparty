import { BUSINESS_TIME_ZONE } from "@/lib/time/zone";

/**
 * Fixed display locale so server (Node) and client (browser) produce identical
 * strings during SSR hydration. `undefined` follows each environment's default
 * and causes mismatches in client components that format dates on both sides.
 */
export const DISPLAY_LOCALE = "en-US";

/** Shared job/date display — always include weekday, always in the business time zone. */

function asDate(d: Date | string | null | undefined): Date | null {
  if (d == null) return null;
  const date = typeof d === "string" ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

/** Short list/calendar form: `Wed, Aug 20, 2026` */
export function formatJobDate(d: Date | string | null | undefined): string {
  const date = asDate(d);
  if (!date) return "—";
  return date.toLocaleDateString(DISPLAY_LOCALE, {
    timeZone: BUSINESS_TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** Date + time for windows: `Wed, Aug 20, 2026, 3:00 PM` */
export function formatJobDateTime(d: Date | string | null | undefined): string {
  const date = asDate(d);
  if (!date) return "—";
  return date.toLocaleString(DISPLAY_LOCALE, {
    timeZone: BUSINESS_TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** List time only: `7:00 AM` */
export function formatShortTime(d: Date | string | null | undefined): string {
  const date = asDate(d);
  if (!date) return "—";
  return date.toLocaleTimeString(DISPLAY_LOCALE, {
    timeZone: BUSINESS_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Compact day label: `Mon, Nov 9` */
export function formatShortWeekdayDate(
  d: Date | string | null | undefined
): string {
  const date = asDate(d);
  if (!date) return "—";
  return date.toLocaleDateString(DISPLAY_LOCALE, {
    timeZone: BUSINESS_TIME_ZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/**
 * Scannable inbox / list timestamp: `7:00 AM`, `Yesterday · 9:00 AM`, or `Mon, Nov 9`.
 * Full value belongs in a `title` tooltip via {@link formatJobDateTime}.
 */
export function formatScannableWhen(
  d: Date | string | null | undefined,
  now: Date = new Date()
): string {
  const date = asDate(d);
  if (!date) return "—";

  const tz = BUSINESS_TIME_ZONE;
  const dayKey = (x: Date) =>
    x.toLocaleDateString("en-CA", { timeZone: tz });
  const todayKey = dayKey(now);
  const targetKey = dayKey(date);

  if (targetKey === todayKey) return formatShortTime(date);

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (targetKey === dayKey(yesterday)) {
    return `Yesterday · ${formatShortTime(date)}`;
  }

  const diffDays =
    (new Date(`${todayKey}T12:00:00`).getTime() -
      new Date(`${targetKey}T12:00:00`).getTime()) /
    86_400_000;

  if (diffDays > 0 && diffDays < 7) {
    return `${formatShortWeekdayDate(date)} · ${formatShortTime(date)}`;
  }

  return formatShortWeekdayDate(date);
}

/** Range for job / load windows. */
export function formatJobDateRange(
  start: Date | string | null | undefined,
  end: Date | string | null | undefined
): string {
  if (!start && !end) return "—";
  if (start && end) {
    return `${formatJobDateTime(start)} → ${formatJobDateTime(end)}`;
  }
  return formatJobDateTime(start ?? end);
}