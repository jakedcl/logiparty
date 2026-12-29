import {
  listApprovedAvailabilityRequests,
  listMyAvailabilityRequests,
  listPendingAvailabilityRequests,
  reviewAvailabilityRequest,
  submitAvailabilityRequest,
  type AvailabilityRequestView,
} from "@/lib/actions/availability";
import type { AvailabilityRequest } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { StatusBadge } from "@/components/ui/status-badge";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import {
  formatJobDateTime,
  formatShortTime,
  formatShortWeekdayDate,
} from "@/lib/format/date";
import { BUSINESS_TIME_ZONE } from "@/lib/time/zone";

type Props = {
  orgId: string;
  canSubmit: boolean;
  canReview: boolean;
};

function dayKey(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: BUSINESS_TIME_ZONE });
}

function windowTitle(start: Date, end: Date): string {
  return `${formatJobDateTime(start)} → ${formatJobDateTime(end)}`;
}

function WindowCell({ start, end }: { start: Date; end: Date }) {
  const sameDay = dayKey(start) === dayKey(end);
  return (
    <time dateTime={start.toISOString()} title={windowTitle(start, end)}>
      <TwoLineCell
        primary={
          sameDay
            ? formatShortWeekdayDate(start)
            : `${formatShortWeekdayDate(start)} · ${formatShortTime(start)}`
        }
        secondary={
          sameDay
            ? `${formatShortTime(start)} – ${formatShortTime(end)}`
            : `through ${formatShortWeekdayDate(end)} · ${formatShortTime(end)}`
        }
      />
    </time>
  );
}

function windowSummary(start: Date, end: Date): string {
  const sameDay = dayKey(start) === dayKey(end);
  if (sameDay) {
    return `${formatShortWeekdayDate(start)} · ${formatShortTime(start)} – ${formatShortTime(end)}`;
  }
  return `${formatShortWeekdayDate(start)} · ${formatShortTime(start)} → ${formatShortWeekdayDate(end)} · ${formatShortTime(end)}`;
}

function ReviewActions({ id }: { id: string }) {
  return (
    <span className="inline-flex items-center justify-end gap-3">
      <form action={reviewAvailabilityRequest} className="inline">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="status" value="Approved" />
        <button type="submit" className="lp-link-quiet">
          Approve
        </button>
      </form>
      <form action={reviewAvailabilityRequest} className="inline">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="status" value="Denied" />
        <button type="submit" className="lp-link-quiet">
          Deny
        </button>
      </form>
    </span>
  );
}

function PendingTable({ rows }: { rows: AvailabilityRequestView[] }) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "person",
            header: "Person",
            render: (req) => (
              <TwoLineCell
                primary={req.userLabel}
                secondary={req.reason || undefined}
              />
            ),
          },
          {
            id: "window",
            header: "When",
            headerClassName: "w-[14rem]",
            render: (req) => (
              <WindowCell start={req.startTime} end={req.endTime} />
            ),
          },
          {
            id: "actions",
            header: "",
            headerClassName: "w-[9rem]",
            align: "right",
            render: (req) => <ReviewActions id={req.id} />,
          },
        ]}
        rows={rows}
        getRowKey={(req) => req.id}
        mobileCard={(req) => ({
          title: req.userLabel,
          subtitle: [windowSummary(req.startTime, req.endTime), req.reason]
            .filter(Boolean)
            .join(" · "),
          footer: <ReviewActions id={req.id} />,
        })}
      />
    </SurfaceCard>
  );
}

function ApprovedTable({ rows }: { rows: AvailabilityRequestView[] }) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "person",
            header: "Person",
            render: (req) => (
              <TwoLineCell
                primary={req.userLabel}
                secondary={req.reason || undefined}
              />
            ),
          },
          {
            id: "window",
            header: "When",
            headerClassName: "w-[14rem]",
            render: (req) => (
              <WindowCell start={req.startTime} end={req.endTime} />
            ),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[7rem]",
            align: "right",
            render: (req) => (
              <StatusBadge status={req.status} kind="request" />
            ),
          },
        ]}
        rows={rows}
        getRowKey={(req) => req.id}
        mobileCard={(req) => ({
          title: req.userLabel,
          subtitle: [windowSummary(req.startTime, req.endTime), req.reason]
            .filter(Boolean)
            .join(" · "),
          footer: <StatusBadge status={req.status} kind="request" />,
        })}
      />
    </SurfaceCard>
  );
}

function MineTable({ rows }: { rows: AvailabilityRequest[] }) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "window",
            header: "When",
            headerClassName: "w-[14rem]",
            render: (req) => (
              <WindowCell start={req.startTime} end={req.endTime} />
            ),
          },
          {
            id: "reason",
            header: "Reason",
            cellClassName: "app-table-meta",
            render: (req) => req.reason || "—",
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[7rem]",
            align: "right",
            render: (req) => (
              <StatusBadge status={req.status} kind="request" />
            ),
          },
        ]}
        rows={rows}
        getRowKey={(req) => req.id}
        mobileCard={(req) => ({
          title: windowSummary(req.startTime, req.endTime),
          subtitle: req.reason || undefined,
          footer: <StatusBadge status={req.status} kind="request" />,
        })}
      />
    </SurfaceCard>
  );
}

export async function TimeOffPanel({ orgId, canSubmit, canReview }: Props) {
  const [mine, pending, approved] = await Promise.all([
    canSubmit ? listMyAvailabilityRequests(orgId) : [],
    canReview ? listPendingAvailabilityRequests(orgId) : [],
    canReview ? listApprovedAvailabilityRequests(orgId) : [],
  ]);

  return (
    <div className="space-y-8">
      {canReview ? (
        <section className="space-y-3">
          <h2 className="app-section-label">
            Pending review
            <span className="lp-section-meta">({pending.length})</span>
          </h2>
          {pending.length === 0 ? (
            <p className="app-empty">No pending requests.</p>
          ) : (
            <PendingTable rows={pending} />
          )}
        </section>
      ) : null}

      {canReview ? (
        <section className="space-y-3">
          <h2 className="app-section-label">
            Approved
            <span className="lp-section-meta">({approved.length})</span>
          </h2>
          {approved.length === 0 ? (
            <p className="app-empty">No approved time off.</p>
          ) : (
            <ApprovedTable rows={approved} />
          )}
        </section>
      ) : null}

      {canSubmit ? (
        <section className="space-y-3">
          <h2 className="app-section-label">
            Your requests
            <span className="lp-section-meta">({mine.length})</span>
          </h2>
          {mine.length === 0 ? (
            <p className="app-empty">
              No requests yet. Use + Request time off below.
            </p>
          ) : (
            <MineTable rows={mine} />
          )}

          <details className="group border-t border-[var(--line)] pt-4">
            <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className="text-[var(--ink-3)] group-open:hidden"
                  aria-hidden
                >
                  +
                </span>
                <span
                  className="hidden text-[var(--ink-3)] group-open:inline"
                  aria-hidden
                >
                  −
                </span>
                Request time off
              </span>
            </summary>
            <form
              action={submitAvailabilityRequest}
              className="mt-3 max-w-xl space-y-3"
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="app-label">
                  Start
                  <input
                    type="datetime-local"
                    name="startTime"
                    required
                    className="mt-1 w-full rounded border border-[var(--line)] px-2 py-1.5 text-sm font-normal"
                  />
                </label>
                <label className="app-label">
                  End
                  <input
                    type="datetime-local"
                    name="endTime"
                    required
                    className="mt-1 w-full rounded border border-[var(--line)] px-2 py-1.5 text-sm font-normal"
                  />
                </label>
              </div>
              <label className="app-label">
                Reason
                <textarea
                  name="reason"
                  rows={2}
                  placeholder="Optional"
                  className="mt-1 w-full rounded border border-[var(--line)] px-2 py-1.5 text-sm font-normal"
                />
              </label>
              <Button type="submit">Submit request</Button>
            </form>
          </details>
        </section>
      ) : null}
    </div>
  );
}
