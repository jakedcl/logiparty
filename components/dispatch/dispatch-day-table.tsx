import Link from "next/link";
import { Truck } from "lucide-react";
import type { DispatchEvent } from "@/lib/jobs/dispatch";
import {
  dispatchRunLabel,
  formatDispatchCrewLabel,
  formatDispatchCrewTitle,
  formatDispatchVenue,
} from "@/lib/jobs/dispatch";
import {
  formatJobDateTime,
  formatShortTime,
} from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { UnassignedBadge } from "@/components/ui/unassigned-badge";
import { SurfaceCard } from "@/components/ui/surface-card";

function venueLine(ev: DispatchEvent): string | null {
  return formatDispatchVenue(ev.venueLabel, ev.venueAddress);
}

function DispatchWhenCell({ ev }: { ev: DispatchEvent }) {
  return (
    <TwoLineCell
      primary={
        <time dateTime={ev.at.toISOString()} title={formatJobDateTime(ev.at)}>
          {formatShortTime(ev.at)}
        </time>
      }
      secondary={dispatchRunLabel(ev.kind)}
      primaryClassName="tabular-nums"
    />
  );
}

function DispatchJobCell({ ev }: { ev: DispatchEvent }) {
  const venue = venueLine(ev);
  return (
    <div className="flex min-w-0 items-start gap-2">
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

function DispatchMobileFooter({ ev }: { ev: DispatchEvent }) {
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
    </>
  );
}

type Props = {
  events: DispatchEvent[];
  emptyMessage: string;
};

export function DispatchDayTable({ events, emptyMessage }: Props) {
  if (events.length === 0) {
    return <p className="app-empty">{emptyMessage}</p>;
  }

  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "when",
            header: "When",
            headerClassName: "w-[7.5rem]",
            cellClassName: "whitespace-nowrap",
            render: (ev) => <DispatchWhenCell ev={ev} />,
          },
          {
            id: "job",
            header: "Job",
            render: (ev) => <DispatchJobCell ev={ev} />,
          },
          {
            id: "truck",
            header: "Truck",
            headerClassName: "w-[10rem]",
            render: (ev) => <DispatchTruckCell trucks={ev.trucks} />,
          },
          {
            id: "crew",
            header: "Crew",
            headerClassName: "w-[7.5rem]",
            render: (ev) => <DispatchCrewCell crewCount={ev.crewCount} />,
          },
        ]}
        rows={events}
        getRowKey={(ev) => `${ev.jobId}-${ev.kind}-${ev.at.toISOString()}`}
        rowHref={(ev) => `/dashboard/jobs/${ev.jobId}`}
        emptyMessage={emptyMessage}
        mobileCard={(ev) => ({
          topStart: (
            <span className="text-xs font-medium text-[var(--ink-2)]">
              {dispatchRunLabel(ev.kind)}
            </span>
          ),
          topEnd: formatShortTime(ev.at),
          title: ev.jobName,
          subtitle: [ev.clientName, venueLine(ev)].filter(Boolean).join(" · "),
          footer: <DispatchMobileFooter ev={ev} />,
          href: `/dashboard/jobs/${ev.jobId}`,
        })}
      />
    </SurfaceCard>
  );
}
