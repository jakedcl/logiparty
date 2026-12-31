import { addDaysToDateKey, dateKeyIn, wallClockToDate } from "@/lib/time/zone";

export type DispatchEventKind = "load_in" | "load_out";

export type DispatchLocation = {
  label: string;
  address: string;
  sortOrder: number;
};

export type DispatchJobRow = {
  id: string;
  name: string;
  status: string;
  clientName: string;
  loadInStart: Date | null;
  loadOutStart: Date | null;
};

export type DispatchEvent = {
  jobId: string;
  jobName: string;
  jobStatus: string;
  kind: DispatchEventKind;
  at: Date;
  dayKey: string;
  clientName: string;
  venueLabel: string | null;
  venueAddress: string | null;
  trucks: string[];
  crewCount: number;
};

function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) {
    throw new Error("Invalid date key");
  }
  return { year, month, day };
}

/** Midnight at the start of a calendar day in `timeZone`. */
export function startOfBusinessDay(dateKey: string, timeZone: string): Date {
  const { year, month, day } = parseDateKey(dateKey);
  return wallClockToDate(
    { year, month, day, hour: 0, minute: 0, second: 0 },
    timeZone
  );
}

/** First and last instant of the days `from` to `to`, both included. */
export function dateKeyRange(
  from: string,
  to: string,
  timeZone: string
): { start: Date; end: Date } {
  const dayAfter = startOfBusinessDay(addDaysToDateKey(to, 1), timeZone);
  return {
    start: startOfBusinessDay(from, timeZone),
    end: new Date(dayAfter.getTime() - 1),
  };
}

/** Inclusive today and tomorrow keys from `now` in `timeZone`. */
export function dispatchDayKeys(
  now: Date,
  timeZone: string
): {
  todayKey: string;
  tomorrowKey: string;
} {
  const todayKey = dateKeyIn(now, timeZone);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  return { todayKey, tomorrowKey };
}

/** Query window: [start of today, start of day after tomorrow) in `timeZone`. */
export function dispatchQueryWindow(
  now: Date,
  timeZone: string
): {
  todayKey: string;
  tomorrowKey: string;
  rangeStart: Date;
  rangeEndExclusive: Date;
} {
  const { todayKey, tomorrowKey } = dispatchDayKeys(now, timeZone);
  const rangeStart = startOfBusinessDay(todayKey, timeZone);
  const rangeEndExclusive = startOfBusinessDay(
    addDaysToDateKey(tomorrowKey, 1),
    timeZone
  );
  return { todayKey, tomorrowKey, rangeStart, rangeEndExclusive };
}

/** Load-in / load-out label for dispatch rows. */
export function dispatchRunLabel(kind: DispatchEventKind): "Load-in" | "Load-out" {
  return kind === "load_in" ? "Load-in" : "Load-out";
}

/**
 * Compact venue line for the job cell. Generic "Venue" labels collapse to the
 * address so the stacked row stays short.
 */
export function formatDispatchVenue(
  venueLabel: string | null | undefined,
  venueAddress: string | null | undefined
): string | null {
  const label = venueLabel?.trim() || null;
  const address = venueAddress?.trim() || null;
  if (label && address) {
    if (/^venue$/i.test(label)) return address;
    return `${label} · ${address}`;
  }
  return address ?? label;
}

/** Default crew phase for a dispatch run so the sheet matches the row. */
export function dispatchDefaultCrewPhase(
  kind: DispatchEventKind
): "LoadIn" | "LoadOut" {
  return kind === "load_out" ? "LoadOut" : "LoadIn";
}

/** Crew count copy for the compact crew column. Null when nobody is assigned. */
export function formatDispatchCrewLabel(crewCount: number): string | null {
  if (crewCount <= 0) return null;
  return crewCount === 1 ? "1 assigned" : `${crewCount} assigned`;
}

/** Native tooltip: dispatch only has a job-level crew count, not a name list. */
export function formatDispatchCrewTitle(crewCount: number): string {
  if (crewCount <= 0) return "No crew assigned to this job";
  if (crewCount === 1) return "1 person assigned to this job";
  return `${crewCount} people assigned to this job`;
}

export function pickVenueLocation(
  locations: DispatchLocation[]
): { label: string; address: string } | null {
  if (locations.length === 0) return null;
  const sorted = [...locations].sort((a, b) => a.sortOrder - b.sortOrder);
  const nonWarehouse = sorted.filter((l) => !/warehouse/i.test(l.label));
  const pool = nonWarehouse.length > 0 ? nonWarehouse : sorted;
  const preferred = pool.find((l) => /venue|load-in|show|site/i.test(l.label));
  const pick = preferred ?? pool[0];
  return { label: pick.label, address: pick.address };
}

export function buildDispatchEvents(
  jobs: DispatchJobRow[],
  dayKeys: { todayKey: string; tomorrowKey: string },
  extras: {
    locationsByJobId: Map<string, DispatchLocation[]>;
    trucksByJobId: Map<string, string[]>;
    crewCountByJobId: Map<string, number>;
  },
  timeZone: string
): DispatchEvent[] {
  const allowed = new Set([dayKeys.todayKey, dayKeys.tomorrowKey]);
  const events: DispatchEvent[] = [];

  for (const job of jobs) {
    const venue = pickVenueLocation(extras.locationsByJobId.get(job.id) ?? []);
    const trucks = extras.trucksByJobId.get(job.id) ?? [];
    const crewCount = extras.crewCountByJobId.get(job.id) ?? 0;
    const base = {
      jobId: job.id,
      jobName: job.name,
      jobStatus: job.status,
      clientName: job.clientName,
      venueLabel: venue?.label ?? null,
      venueAddress: venue?.address ?? null,
      trucks,
      crewCount,
    };

    if (job.loadInStart) {
      const dayKey = dateKeyIn(job.loadInStart, timeZone);
      if (allowed.has(dayKey)) {
        events.push({
          ...base,
          kind: "load_in",
          at: job.loadInStart,
          dayKey,
        });
      }
    }
    if (job.loadOutStart) {
      const dayKey = dateKeyIn(job.loadOutStart, timeZone);
      if (allowed.has(dayKey)) {
        events.push({
          ...base,
          kind: "load_out",
          at: job.loadOutStart,
          dayKey,
        });
      }
    }
  }

  events.sort((a, b) => {
    if (a.dayKey !== b.dayKey) return a.dayKey.localeCompare(b.dayKey);
    return a.at.getTime() - b.at.getTime();
  });
  return events;
}