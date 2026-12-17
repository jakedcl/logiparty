import Link from "next/link";
import { listActivityLogs } from "@/lib/actions/activity-log";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
type Props = {
  orgId: string;
};

export async function ActivityLogPanel({ orgId }: Props) {
  const logs = await listActivityLogs(orgId);

  return (
    <section className="space-y-3">
      <h2 className="app-section-label">
        Entries
        <span className="ml-1.5 font-normal text-[var(--ink-3)]">
          ({logs.length})
        </span>
      </h2>

      {logs.length === 0 ? (
        <p className="py-4 text-sm text-[var(--ink-3)]">No activity recorded yet.</p>
      ) : (
        <SurfaceCard>
          <DataTable
            columns={[
              {
                id: "action",
                header: "Action",
                render: (entry) => (
                  <span className="font-medium text-[var(--ink)]">{entry.action}</span>
                ),
              },
              {
                id: "actor",
                header: "Actor",
                cellClassName: "whitespace-nowrap text-[var(--ink-2)]",
                render: (entry) => entry.actorLabel,
              },
              {
                id: "context",
                header: "Context",
                cellClassName: "text-[var(--ink-3)]",
                render: (entry) => (
                  <>
                    {entry.jobName && entry.jobId ? (
                      <Link
                        href={`/dashboard/jobs/${entry.jobId}`}
                        className="text-[var(--primary-text,var(--primary))] hover:underline"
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
                cellClassName: "text-xs text-[var(--ink-3)] whitespace-nowrap",
                render: (entry) => (
                  <time
                    dateTime={entry.createdAt.toISOString()}
                    title={formatJobDateTime(entry.createdAt)}
                  >
                    {formatScannableWhen(entry.createdAt)}
                  </time>
                ),
              },
            ]}
            rows={logs}
            getRowKey={(entry) => entry.id}
            mobileCard={(entry) => ({
              topEnd: formatScannableWhen(entry.createdAt),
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