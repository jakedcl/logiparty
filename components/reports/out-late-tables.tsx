import Link from "next/link";
import type { OutLateReportRow, ReturningLateReason } from "@/lib/jobs/out-late";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function reasonLabel(reason: ReturningLateReason): string {
  switch (reason) {
    case "past_load_out_incomplete":
      return "Past load-out";
    case "reported_missing":
      return "Missing reported";
    case "overdue_no_checkin":
      return "No check-in";
    default:
      return reason;
  }
}

function itemLabel(row: OutLateReportRow): string {
  return row.itemSku ? `${row.itemSku} — ${row.itemName}` : row.itemName;
}

function itemKind(row: OutLateReportRow): string {
  return row.itemType === "client" ? "Client" : "Equipment";
}

function reasonsText(row: OutLateReportRow): string {
  return row.reasons.length > 0
    ? row.reasons.map(reasonLabel).join(" · ")
    : "—";
}

function jobHref(row: OutLateReportRow): string {
  return `/dashboard/jobs/${row.jobId}`;
}

function OutLateTable({
  rows,
  timeZone,
  showReasons,
}: {
  rows: OutLateReportRow[];
  timeZone: string;
  showReasons: boolean;
}) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "item",
            header: "Item",
            render: (row) => (
              <TwoLineCell primary={itemLabel(row)} secondary={itemKind(row)} />
            ),
          },
          {
            id: "job",
            header: "Job",
            render: (row) => (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link href={jobHref(row)} className="min-w-0 hover:underline">
                  <TwoLineCell
                    primary={row.jobName}
                    secondary={row.clientName}
                  />
                </Link>
                <StatusBadge status={row.jobStatus} kind="job" />
              </div>
            ),
          },
          {
            id: "out",
            header: "Out",
            headerClassName: "w-[4.5rem]",
            align: "right",
            cellClassName: "tabular-nums",
            render: (row) => row.quantityStillOut,
          },
          {
            id: "loaded",
            header: "Loaded",
            headerClassName: "w-[5rem]",
            align: "right",
            cellClassName: "app-table-meta tabular-nums",
            render: (row) => row.quantityLoaded,
          },
          ...(showReasons
            ? [
                {
                  id: "reasons",
                  header: "Why late",
                  cellClassName: "app-table-meta whitespace-nowrap",
                  render: (row: OutLateReportRow) => reasonsText(row),
                },
              ]
            : []),
          {
            id: "loadOutEnd",
            header: "Load-out end",
            headerClassName: "w-[9.5rem]",
            cellClassName: "app-table-meta whitespace-nowrap tabular-nums",
            render: (row) =>
              row.loadOutEnd ? (
                <time
                  dateTime={new Date(row.loadOutEnd).toISOString()}
                  title={formatJobDateTime(row.loadOutEnd, timeZone)}
                >
                  {formatScannableWhen(row.loadOutEnd, timeZone)}
                </time>
              ) : (
                "—"
              ),
          },
        ]}
        rows={rows}
        getRowKey={(row) => row.lineId}
        rowHref={jobHref}
        mobileCard={(row) => ({
          topStart: <StatusBadge status={row.jobStatus} kind="job" />,
          topEnd: `${row.quantityStillOut} out`,
          title: itemLabel(row),
          subtitle: `${row.jobName} · ${row.clientName}`,
          footer: (
            <>
              <span className="app-table-meta">{itemKind(row)}</span>
              <span className="app-table-meta tabular-nums">
                {row.quantityLoaded} loaded
              </span>
              {showReasons ? (
                <span className="app-table-meta">{reasonsText(row)}</span>
              ) : null}
              {row.loadOutEnd ? (
                <time
                  dateTime={new Date(row.loadOutEnd).toISOString()}
                  className="app-table-meta tabular-nums"
                  title={formatJobDateTime(row.loadOutEnd, timeZone)}
                >
                  {formatScannableWhen(row.loadOutEnd, timeZone)}
                </time>
              ) : null}
            </>
          ),
          href: jobHref(row),
        })}
      />
    </SurfaceCard>
  );
}

type Props = {
  outNow: OutLateReportRow[];
  returningLate: OutLateReportRow[];
  timeZone: string;
};

export function OutLateTables({ outNow, returningLate, timeZone }: Props) {
  return (
    <>
      <section className="space-y-3">
        <div>
          <h2 className="app-section-label">
            Out now
            {outNow.length > 0 ? (
              <span className="lp-section-meta">{outNow.length}</span>
            ) : null}
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-2)]">
            Loaded inventory still on active jobs after load-in, not yet fully
            returned.
          </p>
        </div>
        {outNow.length === 0 ? (
          <p className="app-empty">Nothing is out on upcoming or ready jobs.</p>
        ) : (
          <OutLateTable timeZone={timeZone} rows={outNow} showReasons={false} />
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="app-section-label">
            Returning late
            {returningLate.length > 0 ? (
              <span className="lp-section-meta">{returningLate.length}</span>
            ) : null}
          </h2>
          <p className="mt-1 text-sm text-[var(--ink-2)]">
            Past load-out without full check-in, or missing units recorded on
            return.
          </p>
        </div>
        {returningLate.length === 0 ? (
          <p className="app-empty">No overdue returns or missing inventory.</p>
        ) : (
          <OutLateTable timeZone={timeZone} rows={returningLate} showReasons />
        )}
      </section>
    </>
  );
}
