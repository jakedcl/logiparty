import Link from "next/link";
import type { DispatchEvent } from "@/lib/jobs/dispatch";
import { formatJobDateTime } from "@/lib/format/date";
import { StatusBadge } from "@/components/ui/status-badge";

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
    <div className="app-table-wrap -mx-4 sm:mx-0">
      <table className="app-table min-w-[720px]">
        <thead>
          <tr>
            <th className="w-[10rem]">Time</th>
            <th className="w-[6rem]">Type</th>
            <th>Job</th>
            <th>Client</th>
            <th>Venue / address</th>
            <th className="w-[9rem]">Truck</th>
            <th className="w-[4rem] text-right">Crew</th>
          </tr>
        </thead>
        <tbody>
          {events.map((ev) => (
            <tr key={`${ev.jobId}-${ev.kind}-${ev.at.toISOString()}`}>
              <td className="whitespace-nowrap tabular-nums text-neutral-600">
                {formatJobDateTime(ev.at)}
              </td>
              <td className="text-neutral-600">
                {ev.kind === "load_in" ? "Load-in" : "Load-out"}
              </td>
              <td>
                <Link
                  href={`/dashboard/jobs/${ev.jobId}`}
                  className="font-medium text-neutral-900 hover:underline underline-offset-2"
                >
                  {ev.jobName}
                </Link>
                <span className="ml-2 inline-flex align-middle">
                  <StatusBadge status={ev.jobStatus} kind="job" />
                </span>
              </td>
              <td className="text-neutral-600">{ev.clientName}</td>
              <td className="text-neutral-600 text-sm">{venueCell(ev)}</td>
              <td className="text-neutral-600 text-sm">
                {ev.trucks.length > 0 ? ev.trucks.join(", ") : "—"}
              </td>
              <td className="text-right tabular-nums text-neutral-600">
                {ev.crewCount > 0 ? ev.crewCount : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}