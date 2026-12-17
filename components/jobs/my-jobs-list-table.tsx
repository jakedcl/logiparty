import Link from "next/link";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { assignmentPhaseLabel } from "@/lib/format/assignment";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export type MyJobsListRow = {
  id: string;
  name: string;
  status: string;
  clientCompanyName: string;
  jobStart: Date | null;
  phases: string[];
};

export function MyJobsListTable({ jobs }: { jobs: MyJobsListRow[] }) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "name",
            header: "Name",
            render: (job) => (
              <Link
                href={`/dashboard/my-jobs/${job.id}`}
                className="hover:underline"
              >
                <TwoLineCell
                  primary={job.name}
                  secondary={job.clientCompanyName}
                />
              </Link>
            ),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[7rem]",
            render: (job) => <StatusBadge status={job.status} kind="job" />,
          },
          {
            id: "date",
            header: "Date",
            headerClassName: "w-[8.5rem]",
            align: "right",
            cellClassName: "text-neutral-600 whitespace-nowrap tabular-nums text-xs",
            render: (job) =>
              job.jobStart ? (
                <time
                  dateTime={new Date(job.jobStart).toISOString()}
                  title={formatJobDateTime(job.jobStart)}
                >
                  {formatScannableWhen(job.jobStart)}
                </time>
              ) : (
                "—"
              ),
          },
          {
            id: "phase",
            header: "Phase",
            headerClassName: "w-[8rem]",
            cellClassName: "text-neutral-500 text-xs",
            render: (job) =>
              job.phases.length
                ? job.phases.map(assignmentPhaseLabel).join(", ")
                : "—",
          },
          {
            id: "action",
            header: "",
            headerClassName: "w-[4rem]",
            align: "right",
            render: (job) => (
              <Link
                href={`/dashboard/my-jobs/${job.id}`}
                className="text-xs text-neutral-400 hover:text-neutral-700"
              >
                View →
              </Link>
            ),
          },
        ]}
        rows={jobs}
        getRowKey={(job) => job.id}
        rowHref={(job) => `/dashboard/my-jobs/${job.id}`}
        mobileCard={(job) => ({
          topEnd: job.jobStart ? (
            <time
              dateTime={new Date(job.jobStart).toISOString()}
              className="tabular-nums"
              title={formatJobDateTime(job.jobStart)}
            >
              {formatScannableWhen(job.jobStart)}
            </time>
          ) : null,
          title: job.name,
          subtitle: job.clientCompanyName,
          footer: <StatusBadge status={job.status} kind="job" />,
          href: `/dashboard/my-jobs/${job.id}`,
        })}
      />
    </SurfaceCard>
  );
}