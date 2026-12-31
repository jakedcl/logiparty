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

function phaseLabel(phases: string[]): string {
  return phases.length ? phases.map(assignmentPhaseLabel).join(", ") : "—";
}

export function MyJobsListTable({
  jobs,
  timeZone,
}: {
  jobs: MyJobsListRow[];
  timeZone: string;
}) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "name",
            header: "Job",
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
            id: "phase",
            header: "Your shift",
            headerClassName: "w-[8.5rem]",
            cellClassName: "app-table-meta",
            render: (job) => phaseLabel(job.phases),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[7rem]",
            render: (job) => <StatusBadge status={job.status} kind="job" />,
          },
          {
            id: "date",
            header: "When",
            headerClassName: "w-[8.5rem]",
            align: "right",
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
            id: "action",
            header: "",
            headerClassName: "w-[4rem]",
            align: "right",
            render: (job) => (
              <Link
                href={`/dashboard/my-jobs/${job.id}`}
                className="lp-link-quiet"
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
          topStart: job.phases.length ? (
            <span className="app-table-meta">{phaseLabel(job.phases)}</span>
          ) : null,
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
          subtitle: job.clientCompanyName,
          footer: <StatusBadge status={job.status} kind="job" />,
          href: `/dashboard/my-jobs/${job.id}`,
        })}
      />
    </SurfaceCard>
  );
}
