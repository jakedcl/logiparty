import Link from "next/link";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export type PortalJobRow = {
  id: string;
  name: string;
  status: string;
  jobStart: Date | null;
};

export function PortalJobsListTable({
  jobs,
  timeZone,
  actionLabel = "View →",
}: {
  jobs: PortalJobRow[];
  timeZone: string;
  actionLabel?: string;
}) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "name",
            header: "Name",
            render: (job) => (
              <Link
                href={`/portal/jobs/${job.id}`}
                className="hover:underline"
              >
                <TwoLineCell primary={job.name} />
              </Link>
            ),
          },
          {
            id: "date",
            header: "Date",
            headerClassName: "w-[8.5rem]",
            cellClassName: "app-table-meta whitespace-nowrap tabular-nums",
            render: (job) =>
              job.jobStart ? (
                <time
                  dateTime={new Date(job.jobStart).toISOString()}
                  title={formatJobDateTime(job.jobStart, timeZone)}
                >
                  {formatScannableWhen(job.jobStart, timeZone)}
                </time>
              ) : (
                "—"
              ),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[7rem]",
            render: (job) => <StatusBadge status={job.status} kind="job" />,
          },
          {
            id: "action",
            header: "",
            headerClassName: "w-[5.5rem]",
            align: "right",
            render: (job) => (
              <Link
                href={`/portal/jobs/${job.id}`}
                className="lp-link-quiet whitespace-nowrap"
              >
                {actionLabel}
              </Link>
            ),
          },
        ]}
        rows={jobs}
        getRowKey={(job) => job.id}
        rowHref={(job) => `/portal/jobs/${job.id}`}
        emptyMessage="No jobs yet."
        mobileCard={(job) => ({
          topEnd: job.jobStart ? (
            <time
              dateTime={new Date(job.jobStart).toISOString()}
              className="tabular-nums"
              title={formatJobDateTime(job.jobStart, timeZone)}
            >
              {formatScannableWhen(job.jobStart, timeZone)}
            </time>
          ) : null,
          title: job.name,
          footer: <StatusBadge status={job.status} kind="job" />,
          href: `/portal/jobs/${job.id}`,
        })}
      />
    </SurfaceCard>
  );
}
