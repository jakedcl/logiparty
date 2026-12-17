import Link from "next/link";
import type { OutLateReportRow, ReturningLateReason } from "@/lib/jobs/out-late";
import { formatJobDateTime } from "@/lib/format/date";
import { StatusBadge } from "@/components/ui/status-badge";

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

function OutLateTable({
  rows,
  showReasons,
}: {
  rows: OutLateReportRow[];
  showReasons: boolean;
}) {
  return (
    <div className="app-table-wrap -mx-4 sm:mx-0">
      <table className="app-table min-w-[720px]">
        <thead>
          <tr>
            <th>Item</th>
            <th>Client</th>
            <th>Job</th>
            <th className="w-[5rem] text-right">Out</th>
            <th className="w-[5rem] text-right">Loaded</th>
            {showReasons ? <th className="whitespace-nowrap">Why late</th> : null}
            <th className="w-[10rem]">Load-out end</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.lineId}>
              <td>
                <span className="font-medium text-[var(--foreground)]">
                  {row.itemSku ? `${row.itemSku} — ` : ""}
                  {row.itemName}
                </span>
                <span className="ml-2 text-xs text-[var(--muted)]">
                  {row.itemType === "client" ? "Client" : "Equipment"}
                </span>
              </td>
              <td className="text-[var(--muted)]">{row.clientName}</td>
              <td>
                <Link
                  href={`/dashboard/jobs/${row.jobId}`}
                  className="font-medium text-[var(--foreground)] hover:underline underline-offset-2"
                >
                  {row.jobName}
                </Link>
                <span className="ml-2 inline-flex align-middle">
                  <StatusBadge status={row.jobStatus} kind="job" />
                </span>
              </td>
              <td className="text-right tabular-nums">{row.quantityStillOut}</td>
              <td className="text-right tabular-nums text-[var(--muted)]">
                {row.quantityLoaded}
              </td>
              {showReasons ? (
                <td className="whitespace-nowrap text-sm text-[var(--muted)]">
                  {row.reasons.length > 0
                    ? row.reasons.map(reasonLabel).join(" · ")
                    : "—"}
                </td>
              ) : null}
              <td className="whitespace-nowrap text-sm text-[var(--muted)]">
                {row.loadOutEnd ? formatJobDateTime(row.loadOutEnd) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Props = {
  outNow: OutLateReportRow[];
  returningLate: OutLateReportRow[];
};

export function OutLateTables({ outNow, returningLate }: Props) {
  return (
    <>
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold whitespace-nowrap">Out now</h2>
          <p className="text-sm text-[var(--muted)]">
            Loaded inventory still on active jobs after load-in, not yet fully
            returned.
          </p>
        </div>
        {outNow.length === 0 ? (
          <p className="app-empty">Nothing is out on upcoming or ready jobs.</p>
        ) : (
          <OutLateTable rows={outNow} showReasons={false} />
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Returning late</h2>
          <p className="text-sm text-[var(--muted)]">
            Past load-out without full check-in, or missing units recorded on
            return.
          </p>
        </div>
        {returningLate.length === 0 ? (
          <p className="app-empty">No overdue returns or missing inventory.</p>
        ) : (
          <OutLateTable rows={returningLate} showReasons />
        )}
      </section>
    </>
  );
}