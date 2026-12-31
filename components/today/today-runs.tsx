"use client";

import { useState } from "react";
import Link from "next/link";
import { DispatchAssignSheet } from "@/components/dispatch/dispatch-assign-sheet";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import { formatJobDateTime, formatShortTime } from "@/lib/format/date";
import {
  dispatchRunLabel,
  formatDispatchVenue,
  type DispatchEvent,
} from "@/lib/jobs/dispatch";
import {
  dispatchRunKey,
  type DispatchProblem,
} from "@/lib/jobs/dispatch-alerts";
import { jobStatusLabel } from "@/lib/jobs/status-display";

export type TodayRun = Omit<DispatchEvent, "at"> & {
  at: string;
  problems: DispatchProblem[];
};

function fixLabel(problems: DispatchProblem[]): string {
  if (problems.length > 1) return "Fix";
  switch (problems[0].kind) {
    case "missing_truck":
      return "Assign truck";
    case "missing_crew":
      return "Assign crew";
    case "truck_overlap":
      return "Change truck";
  }
}

/** A missing truck or crew is said once, in the row's problem line or here. */
function crewLine(run: TodayRun): string {
  const missing = run.problems.some((p) => p.kind === "missing_crew");
  const crew = run.crewCount > 0 ? `${run.crewCount} crew` : "No crew";
  const status = jobStatusLabel(run.jobStatus);
  return missing ? status : `${crew} · ${status}`;
}

function truckLine(run: TodayRun): string | null {
  if (run.trucks.length > 0) return run.trucks.join(", ");
  return run.problems.some((p) => p.kind === "missing_truck")
    ? null
    : "No truck";
}

type Props = {
  runs: TodayRun[];
  timeZone: string;
};

export function TodayRuns({ runs, timeZone }: Props) {
  const [active, setActive] = useState<TodayRun | null>(null);

  return (
    <>
      <PlainRows>
        {runs.map((run) => {
          const venue = formatDispatchVenue(run.venueLabel, run.venueAddress);
          const hasProblem = run.problems.length > 0;
          return (
            <PlainRow
              key={dispatchRunKey(run)}
              lead={
                <>
                  <time
                    dateTime={run.at}
                    title={formatJobDateTime(run.at, timeZone)}
                    className="lp-row-title block"
                  >
                    {formatShortTime(run.at, timeZone)}
                  </time>
                  <span className="lp-row-detail block">
                    {dispatchRunLabel(run.kind)}
                  </span>
                </>
              }
              title={
                <Link
                  href={`/dashboard/jobs/${run.jobId}`}
                  className="hover:underline"
                >
                  {run.jobName}
                </Link>
              }
              detail={[run.clientName, venue].filter(Boolean).join(", ")}
              aside={
                <>
                  {truckLine(run) ? (
                    <span className="lp-row-aside-main">{truckLine(run)}</span>
                  ) : null}
                  <span className="lp-row-detail">
                    {crewLine(run)}
                  </span>
                </>
              }
              action={
                hasProblem ? null : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Assign truck and crew for ${run.jobName}`}
                    onClick={() => setActive(run)}
                  >
                    Assign
                  </Button>
                )
              }
            >
              {hasProblem ? (
                <div className="lp-row-fix">
                  <span className="lp-row-problem">
                    {run.problems.map((p) => p.message).join(". ")}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`${fixLabel(run.problems)} for ${run.jobName}`}
                    onClick={() => setActive(run)}
                  >
                    {fixLabel(run.problems)}
                  </Button>
                </div>
              ) : null}
            </PlainRow>
          );
        })}
      </PlainRows>
      {active ? (
        <DispatchAssignSheet
          jobId={active.jobId}
          jobName={active.jobName}
          runKind={active.kind}
          open
          onOpenChange={(open) => {
            if (!open) setActive(null);
          }}
        />
      ) : null}
    </>
  );
}
