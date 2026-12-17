"use client";

import Link from "next/link";
import { useState } from "react";
import type { DispatchEvent } from "@/lib/jobs/dispatch";
import { formatShortTime } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { FlatSegmented } from "@/components/ui/flat-segmented";
import { SurfaceCard, SurfaceCardHeader } from "@/components/ui/surface-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { UnassignedBadge } from "@/components/ui/unassigned-badge";

function venueLine(ev: DispatchEvent): string {
  if (ev.venueLabel && ev.venueAddress) {
    if (/^venue$/i.test(ev.venueLabel.trim())) return ev.venueAddress;
    return `${ev.venueLabel}, ${ev.venueAddress}`;
  }
  return ev.venueAddress ?? ev.venueLabel ?? "—";
}

type Props = {
  todayLabel: string;
  tomorrowLabel: string;
  todayEvents: DispatchEvent[];
  tomorrowEvents: DispatchEvent[];
};

export function DashboardDispatchCard({
  todayLabel,
  tomorrowLabel,
  todayEvents,
  tomorrowEvents,
}: Props) {
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const events = day === "today" ? todayEvents : tomorrowEvents;
  const dayLabel = day === "today" ? todayLabel : tomorrowLabel;

  return (
    <SurfaceCard>
      <SurfaceCardHeader>
        <h2 className="text-[13.5px] font-semibold text-[var(--ink)]">
          Today’s dispatch
        </h2>
        <span className="text-xs text-[var(--ink-3)]">{dayLabel}</span>
        <FlatSegmented
          className="ml-1"
          value={day}
          onChange={(id) => setDay(id as "today" | "tomorrow")}
          segments={[
            { id: "today", label: "Today" },
            { id: "tomorrow", label: "Tomorrow" },
          ]}
        />
        <Link
          href="/dashboard/dispatch"
          className="ml-auto text-xs font-medium text-[var(--primary-text,var(--primary))]"
        >
          Open dispatch →
        </Link>
      </SurfaceCardHeader>
      <DataTable
        columns={[
          {
            id: "time",
            header: "Time",
            headerClassName: "w-[5.5rem]",
            cellClassName: "tabular-nums text-[var(--ink-2)] whitespace-nowrap",
            render: (ev) => formatShortTime(ev.at),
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
              <TwoLineCell primary={ev.jobName} secondary={ev.clientName} />
            ),
          },
          {
            id: "venue",
            header: "Venue",
            cellClassName: "text-[var(--ink-2)] text-[13px] max-w-[12rem]",
            render: (ev) => venueLine(ev),
          },
          {
            id: "truck",
            header: "Truck",
            headerClassName: "w-[8rem]",
            render: (ev) =>
              ev.trucks.length > 0 ? (
                <span className="text-[var(--ink-2)]">{ev.trucks.join(", ")}</span>
              ) : (
                <UnassignedBadge />
              ),
          },
          {
            id: "crew",
            header: "Crew",
            headerClassName: "w-[3.5rem]",
            align: "right",
            cellClassName: "tabular-nums text-[var(--ink-2)]",
            render: (ev) => (ev.crewCount > 0 ? ev.crewCount : "—"),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[6.5rem]",
            render: (ev) => <StatusBadge status={ev.jobStatus} kind="job" />,
          },
        ]}
        rows={events}
        getRowKey={(ev) => `${ev.jobId}-${ev.kind}-${ev.at.toISOString()}`}
        rowHref={(ev) => `/dashboard/jobs/${ev.jobId}`}
        emptyMessage={
          day === "today"
            ? "No load-ins or load-outs scheduled for today."
            : "No load-ins or load-outs scheduled for tomorrow."
        }
        mobileCard={(ev) => ({
          topStart: (
            <StatusBadge status={ev.jobStatus} kind="job" />
          ),
          topEnd: formatShortTime(ev.at),
          title: ev.jobName,
          subtitle: `${ev.clientName} · ${venueLine(ev)}`,
          footer:
            ev.trucks.length > 0 ? (
              <span className="text-xs text-[var(--ink-3)]">
                {ev.kind === "load_in" ? "Load-in" : "Load-out"} · {ev.trucks.join(", ")}
              </span>
            ) : (
              <UnassignedBadge />
            ),
          href: `/dashboard/jobs/${ev.jobId}`,
        })}
      />
    </SurfaceCard>
  );
}