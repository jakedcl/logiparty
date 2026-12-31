import Link from "next/link";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export type JobsListRow = {
  id: string;
  name: string;
  status: string;
  clientCompanyId: string;
  jobStart: Date | null;
};

type Props = {
  jobs: JobsListRow[];
  companyName: Map<string, string>;
  timeZone: string;
  hrefBase: string;
  actionLabel?: string;
  showDraftHint?: boolean;
};

function DraftHint({
  show,
  status,
}: {
  show: boolean;
  status: string;
}) {
  if (!show || status !== "draft") return null;
  return <span className="app-table-meta">needs accept</span>;
}

export function JobsListTable({
  jobs,
  companyName,
  timeZone,
  hrefBase,
  actionLabel = "Edit →",
  showDraftHint = true,
}: Props) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "name",
            header: "Job",
            render: (job) => (
              <Link href={`${hrefBase}/${job.id}`} className="hover:underline">
                <TwoLineCell
                  primary={job.name}
                  secondary={companyName.get(job.clientCompanyId) ?? "Client"}
                />
              </Link>
            ),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[9rem]",
            render: (job) => (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <StatusBadge status={job.status} kind="job" />
                <DraftHint show={showDraftHint} status={job.status} />
              </span>
            ),
          },
          {
            id: "date",
            header: "Date",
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
                href={`${hrefBase}/${job.id}`}
                className="lp-link-quiet"
              >
                {actionLabel}
              </Link>
            ),
          },
        ]}
        rows={jobs}
        getRowKey={(job) => job.id}
        rowHref={(job) => `${hrefBase}/${job.id}`}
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
          subtitle: companyName.get(job.clientCompanyId) ?? "Client",
          footer: (
            <>
              <StatusBadge status={job.status} kind="job" />
              <DraftHint show={showDraftHint} status={job.status} />
            </>
          ),
          href: `${hrefBase}/${job.id}`,
        })}
      />
    </SurfaceCard>
  );
}
