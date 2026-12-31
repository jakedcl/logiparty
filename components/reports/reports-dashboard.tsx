import Link from "next/link";
import {
  jobStatusBarClass,
  sortJobStatusCounts,
} from "@/lib/jobs/status-display";
import { loadOutLateReport } from "@/lib/actions/out-late-report";
import { loadReports } from "@/lib/actions/reports";
import { OutLateTables } from "@/components/reports/out-late-tables";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { dateKeyRange } from "@/lib/jobs/dispatch";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { ReportsFilters } from "@/components/reports/reports-filters";
import { StatusBadge } from "@/components/ui/status-badge";

function StatusBar({
  status,
  value,
  max,
}: {
  status: string;
  value: number;
  max: number;
}) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <StatusBadge status={status} kind="job" />
        <span className="tabular-nums text-[var(--ink-3)]">{value}</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
        <div
          className={`h-full rounded-full ${jobStatusBarClass(status)}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export async function ReportsDashboard({
  orgId,
  from,
  to,
  timeZone,
}: {
  orgId: string;
  /** "YYYY-MM-DD", both days included. */
  from: string;
  to: string;
  timeZone: string;
}) {
  const effectiveNow = await getEffectiveNow();
  const range = dateKeyRange(from, to, timeZone);
  const [data, outLate] = await Promise.all([
    loadReports(orgId, range.start, range.end),
    loadOutLateReport(orgId, effectiveNow),
  ]);
  const jobsByStatus = sortJobStatusCounts(data.jobsByStatus);
  const totalJobs = jobsByStatus.reduce((n, r) => n + r.count, 0);
  const maxStatus = Math.max(...jobsByStatus.map((r) => r.count), 1);
  const maxCrew = Math.max(...data.crewWorkload.map((r) => r.jobs), 1);
  const maxFleet = Math.max(
    ...data.fleetUtilization.map((r) => r.assignments),
    1
  );

  return (
    <div className="space-y-8">
      <OutLateTables
        outNow={outLate.outNow}
        returningLate={outLate.returningLate}
        timeZone={timeZone}
      />
      <ReportsFilters from={from} to={to} />
      <section className="space-y-3">
        <h2 className="app-section-label">Jobs by status</h2>
        {totalJobs === 0 ? (
          <p className="app-empty">No jobs created in this date range.</p>
        ) : (
          <div className="space-y-4">
            {jobsByStatus.map((row) => (
              <StatusBar
                key={row.status}
                status={row.status}
                value={row.count}
                max={maxStatus}
              />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="app-section-label">Upcoming load-ins & load-outs</h2>
        {data.upcomingLoadEvents.length === 0 ? (
          <p className="app-empty">Nothing scheduled in upcoming or ready jobs.</p>
        ) : (
          <SurfaceCard>
            <DataTable
              columns={[
                {
                  id: "job",
                  header: "Job",
                  render: (ev) => (
                    <Link
                      href={`/dashboard/jobs/${ev.id}`}
                      className="font-medium text-[var(--ink)] hover:underline"
                    >
                      {ev.name}
                    </Link>
                  ),
                },
                {
                  id: "kind",
                  header: "Run",
                  headerClassName: "w-[6.5rem]",
                  cellClassName: "text-[var(--ink-2)]",
                  render: (ev) =>
                    ev.kind === "load_in" ? "Load-in" : "Load-out",
                },
                {
                  id: "when",
                  header: "When",
                  headerClassName: "w-[10rem]",
                  align: "right",
                  cellClassName: "app-table-meta whitespace-nowrap tabular-nums",
                  render: (ev) => (
                    <time
                      dateTime={ev.at.toISOString()}
                      title={formatJobDateTime(ev.at, timeZone)}
                    >
                      {formatScannableWhen(ev.at, timeZone)}
                    </time>
                  ),
                },
              ]}
              rows={data.upcomingLoadEvents}
              getRowKey={(ev) => `${ev.id}-${ev.kind}-${ev.at.toISOString()}`}
              rowHref={(ev) => `/dashboard/jobs/${ev.id}`}
              mobileCard={(ev) => ({
                topStart: ev.kind === "load_in" ? "Load-in" : "Load-out",
                topEnd: formatScannableWhen(ev.at, timeZone),
                title: ev.name,
                href: `/dashboard/jobs/${ev.id}`,
              })}
            />
          </SurfaceCard>
        )}
      </section>

      <section className="grid gap-8 md:grid-cols-2">
        <div className="space-y-3">
          <h2 className="app-section-label">Most reserved SKUs</h2>
          {data.topReservedSkus.length === 0 ? (
            <p className="app-empty">No active reservations on upcoming jobs.</p>
          ) : (
            <SurfaceCard>
              <DataTable
                columns={[
                  {
                    id: "sku",
                    header: "SKU",
                    render: (row) => (
                      <TwoLineCell primary={row.sku} secondary={row.name} />
                    ),
                  },
                  {
                    id: "reserved",
                    header: "Reserved",
                    headerClassName: "w-[6rem]",
                    align: "right",
                    cellClassName: "tabular-nums",
                    render: (row) => row.reserved,
                  },
                ]}
                rows={data.topReservedSkus}
                getRowKey={(row) => row.sku}
                mobileCard={(row) => ({
                  title: row.sku,
                  subtitle: row.name,
                  topEnd: String(row.reserved),
                })}
              />
            </SurfaceCard>
          )}
        </div>
        <div className="space-y-3">
          <h2 className="app-section-label">Crew workload</h2>
          {data.crewWorkload.length === 0 ? (
            <p className="app-empty">No crew assignments yet.</p>
          ) : (
            <div className="space-y-3">
              {data.crewWorkload.map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium text-[var(--ink)]">
                      {row.label}
                    </span>
                    <span className="text-[var(--ink-3)]">{row.jobs} jobs</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-hover)]">
                    <div
                      className="h-2 rounded-full bg-[var(--primary)]"
                      style={{
                        width: `${Math.round((row.jobs / maxCrew) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="app-section-label">Fleet utilization</h2>
        {data.fleetUtilization.length === 0 ? (
          <p className="app-empty">No fleet assignments yet.</p>
        ) : (
          <div className="space-y-3">
            {data.fleetUtilization.map((row) => (
              <div key={row.name} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-[var(--ink)]">
                    {row.name}
                  </span>
                  <span className="text-[var(--ink-3)]">
                    {row.assignments} assignments
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-hover)]">
                  <div
                    className="h-2 rounded-full bg-[var(--primary)]"
                    style={{
                      width: `${Math.round((row.assignments / maxFleet) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
