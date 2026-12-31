import Link from "next/link";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import { StatusBadge } from "@/components/ui/status-badge";
import { assignmentPhaseLabel } from "@/lib/format/assignment";
import {
  formatJobDateTime,
  formatShortTime,
  formatShortWeekdayDate,
} from "@/lib/format/date";
import type { MyShift } from "@/lib/jobs/my-shifts";
import { dateKeyIn } from "@/lib/time/zone";

/** One row per shift. The whole row opens the job. */
export function MyShiftRows({
  shifts,
  now,
  timeZone,
  showStatus = false,
}: {
  shifts: MyShift[];
  now: Date;
  timeZone: string;
  showStatus?: boolean;
}) {
  const today = dateKeyIn(now, timeZone);
  return (
    <PlainRows className="lp-rows-link">
      {shifts.map(({ key, job, phase, start, end }) => (
        <PlainRow
          key={key}
          lead={
            start ? (
              <time
                dateTime={start.toISOString()}
                title={formatJobDateTime(start, timeZone)}
              >
                <span className="lp-row-title block">
                  {dateKeyIn(start, timeZone) === today
                    ? "Today"
                    : formatShortWeekdayDate(start, timeZone)}
                </span>
                <span className="lp-row-detail block">
                  {formatShortTime(start, timeZone)}
                </span>
              </time>
            ) : (
              <span className="lp-row-detail">No time yet</span>
            )
          }
          title={<Link href={`/dashboard/my-jobs/${job.id}`}>{job.name}</Link>}
          detail={job.clientCompanyName}
          aside={
            showStatus ? (
              <StatusBadge status={job.status} kind="job" />
            ) : (
              <>
                <span className="lp-row-aside-main">
                  {assignmentPhaseLabel(phase)}
                </span>
                {end ? (
                  <span className="lp-row-detail">
                    until{" "}
                    {start &&
                    dateKeyIn(start, timeZone) !== dateKeyIn(end, timeZone)
                      ? `${formatShortWeekdayDate(end, timeZone)}, `
                      : ""}
                    {formatShortTime(end, timeZone)}
                  </span>
                ) : null}
              </>
            )
          }
        />
      ))}
    </PlainRows>
  );
}
