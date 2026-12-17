import Link from "next/link";
import type { DispatchEvent } from "@/lib/jobs/dispatch";
import { formatScannableWhen, formatShortTime } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { UnassignedBadge } from "@/components/ui/unassigned-badge";
import { SurfaceCard } from "@/components/ui/surface-card";

function venueCell(ev: DispatchEvent): string {
  if (ev.venueLabel && ev.venueAddress) {
    if (/^venue$/i.test(ev.venueLabel.trim())) return ev.venueAddress;
    return `${ev.venueLabel} · ${ev.venueAddress}`;
  }
  return ev.venueAddress ?? ev.venueLabel ?? "—";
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
            id: "time",
            header: "Time",
            headerClassName: "w-[6.5rem]",
            cellClassName: "tabular-nums whitespace-nowrap text-[var(--ink-2)]",
            render: (ev) => (
              <time dateTime={ev.at.toISOString()} title={ev.at.toISOString()}>
                {formatShortTime(ev.at)}
              </time>
            ),
          },
          {
            id: "run",
            header: "Run",
            headerClassName: "w-[5.5rem]",
            cellClassName: "text-[var(--ink-2)]",
            render: (ev) => (ev.kind === "load_in" ? "Load-in" : "Load-out"),
          },
          {
            id: "job",
            header: "Job",
            render: (ev) => (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link
                  href={`/dashboard/jobs/${ev.jobId}`}
                  className="min-w-0 hover:underline"
                >
                  <TwoLineCell primary={ev.jobName} secondary={ev.clientName} />
                </Link>
                <StatusBadge status={ev.jobStatus} kind="job" />
              </div>
            ),
          },
          {
            id: "venue",
            header: "Venue",
            cellClassName: "text-[13px] text-[var(--ink-2)]",
            render: (ev) => venueCell(ev),
          },
          {
            id: "truck",
            header: "Truck",
            headerClassName: "w-[8rem]",
            render: (ev) =>
              ev.trucks.length > 0 ? (
                ev.trucks.join(", ")
              ) : (
                <UnassignedBadge />
              ),
          },
          {
            id: "crew",
            header: "Crew",
            headerClassName: "w-[4rem]",
            align: "right",
            cellClassName: "tabular-nums text-[var(--ink-2)]",
            render: (ev) => (ev.crewCount > 0 ? ev.crewCount : "—"),
          },
        ]}
        rows={events}
        getRowKey={(ev) => `${ev.jobId}-${ev.kind}-${ev.at.toISOString()}`}
        rowHref={(ev) => `/dashboard/jobs/${ev.jobId}`}
        emptyMessage={emptyMessage}
        mobileCard={(ev) => ({
          topStart: (
            <span className="text-xs font-medium text-[var(--ink-2)]">
              {ev.kind === "load_in" ? "Load-in" : "Load-out"}
            </span>
          ),
          topEnd: formatScannableWhen(ev.at),
          title: ev.jobName,
          subtitle: `${ev.clientName} · ${venueCell(ev)}`,
          footer:
            ev.trucks.length > 0 ? (
              <StatusBadge status={ev.jobStatus} kind="job" />
            ) : (
              <>
                <UnassignedBadge />
                <StatusBadge status={ev.jobStatus} kind="job" />
              </>
            ),
          href: `/dashboard/jobs/${ev.jobId}`,
        })}
      />
    </SurfaceCard>
  );
}