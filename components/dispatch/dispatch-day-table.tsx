"use client";

import { useState } from "react";
import Link from "next/link";
import { Truck } from "lucide-react";
import { DispatchAssignSheet } from "@/components/dispatch/dispatch-assign-sheet";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { UnassignedBadge } from "@/components/ui/unassigned-badge";
import {
  formatJobDateTime,
  formatShortTime,
} from "@/lib/format/date";
import type { DispatchEvent } from "@/lib/jobs/dispatch";
import {
  dispatchRunLabel,
  formatDispatchCrewLabel,
  formatDispatchCrewTitle,
  formatDispatchVenue,
} from "@/lib/jobs/dispatch";

type DispatchTableEvent = Omit<DispatchEvent, "at"> & { at: Date | string };

function eventAtIso(at: Date | string): string {
  return typeof at === "string" ? at : at.toISOString();
}

function venueLine(ev: DispatchTableEvent): string | null {
  return formatDispatchVenue(ev.venueLabel, ev.venueAddress);
}

function DispatchWhenCell({
  ev,
  timeZone,
}: {
  ev: DispatchTableEvent;
  timeZone: string;
}) {
  return (
    <TwoLineCell
      primary={
        <time dateTime={eventAtIso(ev.at)} title={formatJobDateTime(ev.at, timeZone)}>
          {formatShortTime(ev.at, timeZone)}
        </time>
      }
      secondary={dispatchRunLabel(ev.kind)}
      primaryClassName="tabular-nums"
    />
  );
}

function DispatchJobCell({ ev }: { ev: DispatchTableEvent }) {
  const venue = venueLine(ev);
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <Link
        href={`/dashboard/jobs/${ev.jobId}`}
        className="min-w-0 hover:underline"
      >
        <TwoLineCell primary={ev.jobName} secondary={ev.clientName} />
        {venue ? (
          <div className="mt-0.5 line-clamp-2 text-xs leading-snug text-[var(--ink-3)]">
            {venue}
          </div>
        ) : null}
      </Link>
      <StatusBadge status={ev.jobStatus} kind="job" className="mt-0.5 shrink-0" />
    </div>
  );
}

function DispatchTruckCell({ trucks }: { trucks: string[] }) {
  if (trucks.length === 0) return <UnassignedBadge />;
  if (trucks.length === 1) {
    return (
      <span className="inline-flex min-w-0 items-center gap-1.5 text-[13px] text-[var(--ink)]">
        <Truck className="h-4 w-4 shrink-0 text-[var(--ink-3)]" aria-hidden />
        <span className="truncate">{trucks[0]}</span>
      </span>
    );
  }
  return (
    <TwoLineCell
      primary={
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Truck className="h-4 w-4 shrink-0 text-[var(--ink-3)]" aria-hidden />
          <span className="truncate">{trucks[0]}</span>
        </span>
      }
      secondary={trucks.slice(1).join(", ")}
    />
  );
}

function DispatchCrewCell({ crewCount }: { crewCount: number }) {
  const label = formatDispatchCrewLabel(crewCount);
  if (!label) return <UnassignedBadge />;
  return (
    <span
      className="whitespace-nowrap text-[13px] tabular-nums text-[var(--ink-2)]"
      title={formatDispatchCrewTitle(crewCount)}
    >
      {label}
    </span>
  );
}

function AssignButton({
  ev,
  onAssign,
}: {
  ev: DispatchTableEvent;
  onAssign: (ev: DispatchTableEvent) => void;
}) {
  return (
    <button
      type="button"
      className="lp-link-quiet whitespace-nowrap text-[13px]"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onAssign(ev);
      }}
    >
      Assign
    </button>
  );
}

function DispatchMobileFooter({
  ev,
  onAssign,
}: {
  ev: DispatchTableEvent;
  onAssign?: (ev: DispatchTableEvent) => void;
}) {
  return (
    <>
      {ev.trucks.length > 0 ? (
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-[var(--ink-2)]">
          <Truck className="h-4 w-4 shrink-0 text-[var(--ink-3)]" aria-hidden />
          <span className="truncate">{ev.trucks.join(", ")}</span>
        </span>
      ) : (
        <UnassignedBadge />
      )}
      <DispatchCrewCell crewCount={ev.crewCount} />
      <StatusBadge status={ev.jobStatus} kind="job" />
      {onAssign ? <AssignButton ev={ev} onAssign={onAssign} /> : null}
    </>
  );
}

type Props = {
  events: DispatchTableEvent[];
  timeZone: string;
  emptyMessage: string;
  /** Dispatch page only. The dashboard home reuses this table as a read-only list. */
  assignable?: boolean;
};

export function DispatchDayTable({
  events,
  timeZone,
  emptyMessage,
  assignable = false,
}: Props) {
  const [active, setActive] = useState<DispatchTableEvent | null>(null);

  if (events.length === 0) {
    return <p className="app-empty">{emptyMessage}</p>;
  }

  const columns = [
    {
      id: "when",
      header: "When",
      headerClassName: "w-[7.5rem]",
      cellClassName: "whitespace-nowrap",
      render: (ev: DispatchTableEvent) => (
        <DispatchWhenCell ev={ev} timeZone={timeZone} />
      ),
    },
    {
      id: "job",
      header: "Job",
      render: (ev: DispatchTableEvent) => <DispatchJobCell ev={ev} />,
    },
    {
      id: "truck",
      header: "Truck",
      headerClassName: "w-[10rem]",
      render: (ev: DispatchTableEvent) => (
        <DispatchTruckCell trucks={ev.trucks} />
      ),
    },
    {
      id: "crew",
      header: "Crew",
      headerClassName: "w-[7.5rem]",
      render: (ev: DispatchTableEvent) => (
        <DispatchCrewCell crewCount={ev.crewCount} />
      ),
    },
    ...(assignable
      ? [
          {
            id: "assign",
            header: <span className="sr-only">Assign</span>,
            headerClassName: "w-[4.5rem]",
            align: "right" as const,
            render: (ev: DispatchTableEvent) => (
              <AssignButton ev={ev} onAssign={setActive} />
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <SurfaceCard>
        <DataTable
          columns={columns}
          rows={events}
          getRowKey={(ev) => `${ev.jobId}-${ev.kind}-${eventAtIso(ev.at)}`}
          rowHref={
            assignable ? undefined : (ev) => `/dashboard/jobs/${ev.jobId}`
          }
          emptyMessage={emptyMessage}
          mobileCard={(ev) => ({
            topStart: (
              <span className="text-xs font-medium text-[var(--ink-2)]">
                {dispatchRunLabel(ev.kind)}
              </span>
            ),
            topEnd: formatShortTime(ev.at, timeZone),
            title: assignable ? (
              <Link
                href={`/dashboard/jobs/${ev.jobId}`}
                className="hover:underline"
              >
                {ev.jobName}
              </Link>
            ) : (
              ev.jobName
            ),
            subtitle: [ev.clientName, venueLine(ev)].filter(Boolean).join(" · "),
            footer: (
              <DispatchMobileFooter
                ev={ev}
                onAssign={assignable ? setActive : undefined}
              />
            ),
            href: assignable ? undefined : `/dashboard/jobs/${ev.jobId}`,
          })}
        />
      </SurfaceCard>
      {assignable && active ? (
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
