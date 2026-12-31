import Link from "next/link";
import { listActivityLogs } from "@/lib/actions/activity-log";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

type Props = {
  orgId: string;
};

export async function ActivityLogPanel({ orgId }: Props) {
  const [logs, timeZone] = await Promise.all([
    listActivityLogs(orgId),
    getOrgTimeZone(orgId),
  ]);

  return (
    <section className="space-y-3">
      <h2 className="app-section-label">
        Entries
        <span className="lp-section-meta">({logs.length})</span>
      </h2>

      {logs.length === 0 ? (
        <p className="app-empty">No activity recorded yet.</p>
      ) : (
        <SurfaceCard>
          <DataTable
            columns={[
              {
                id: "action",
                header: "Action",
                render: (entry) => (
                  <TwoLineCell
                    primary={entry.action}
                    secondary={entry.actorLabel}
                  />
                ),
              },
              {
                id: "context",
                header: "Context",
                cellClassName: "app-table-meta",
                render: (entry) => (
                  <>
                    {entry.jobName && entry.jobId ? (
                      <Link
                        href={`/dashboard/jobs/${entry.jobId}`}
                        className="lp-link-quiet"
                      >
                        {entry.jobName}
                      </Link>
                    ) : null}
                    {entry.entityType ? (
                      <span>
                        {entry.jobName && entry.jobId ? " · " : null}
                        {entry.entityType}
                      </span>
                    ) : null}
                    {!entry.jobName && !entry.entityType ? "—" : null}
                  </>
                ),
              },
              {
                id: "when",
                header: "When",
                align: "right",
                headerClassName: "w-[8rem]",
                cellClassName: "app-table-meta whitespace-nowrap",
                render: (entry) => (
                  <time
                    dateTime={entry.createdAt.toISOString()}
                    title={formatJobDateTime(entry.createdAt, timeZone)}
                  >
                    {formatScannableWhen(entry.createdAt, timeZone)}
                  </time>
                ),
              },
            ]}
            rows={logs}
            getRowKey={(entry) => entry.id}
            mobileCard={(entry) => ({
              topEnd: formatScannableWhen(entry.createdAt, timeZone),
              title: entry.action,
              subtitle: [entry.actorLabel, entry.jobName ?? entry.entityType]
                .filter(Boolean)
                .join(" · "),
            })}
          />
        </SurfaceCard>
      )}
    </section>
  );
}