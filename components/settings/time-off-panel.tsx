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
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { dateKeyIn } from "@/lib/time/zone";

type Props = {
  orgId: string;
  canSubmit: boolean;
  canReview: boolean;
};

function windowTitle(start: Date, end: Date, timeZone: string): string {
  return `${formatJobDateTime(start, timeZone)} → ${formatJobDateTime(end, timeZone)}`;
}

function WindowCell({
  start,
  end,
  timeZone,
}: {
  start: Date;
  end: Date;
  timeZone: string;
}) {
  const sameDay = dateKeyIn(start, timeZone) === dateKeyIn(end, timeZone);
  return (
    <time dateTime={start.toISOString()} title={windowTitle(start, end, timeZone)}>
      <TwoLineCell
        primary={
          sameDay
            ? formatShortWeekdayDate(start, timeZone)
            : `${formatShortWeekdayDate(start, timeZone)} · ${formatShortTime(start, timeZone)}`
        }
        secondary={
          sameDay
            ? `${formatShortTime(start, timeZone)} – ${formatShortTime(end, timeZone)}`
            : `through ${formatShortWeekdayDate(end, timeZone)} · ${formatShortTime(end, timeZone)}`
        }
      />
    </time>
  );
}

function windowSummary(start: Date, end: Date, timeZone: string): string {
  const sameDay = dateKeyIn(start, timeZone) === dateKeyIn(end, timeZone);
  if (sameDay) {
    return `${formatShortWeekdayDate(start, timeZone)} · ${formatShortTime(start, timeZone)} – ${formatShortTime(end, timeZone)}`;
  }
  return `${formatShortWeekdayDate(start, timeZone)} · ${formatShortTime(start, timeZone)} → ${formatShortWeekdayDate(end, timeZone)} · ${formatShortTime(end, timeZone)}`;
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

function PendingTable({
  rows,
  timeZone,
}: {
  rows: AvailabilityRequestView[];
  timeZone: string;
}) {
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
              <WindowCell
                start={req.startTime}
                end={req.endTime}
                timeZone={timeZone}
              />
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
          subtitle: [windowSummary(req.startTime, req.endTime, timeZone), req.reason]
            .filter(Boolean)
            .join(" · "),
          footer: <ReviewActions id={req.id} />,
        })}
      />
    </SurfaceCard>
  );
}

function ApprovedTable({
  rows,
  timeZone,
}: {
  rows: AvailabilityRequestView[];
  timeZone: string;
}) {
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
              <WindowCell
                start={req.startTime}
                end={req.endTime}
                timeZone={timeZone}
              />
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
          subtitle: [windowSummary(req.startTime, req.endTime, timeZone), req.reason]
            .filter(Boolean)
            .join(" · "),
          footer: <StatusBadge status={req.status} kind="request" />,
        })}
      />
    </SurfaceCard>
  );
}

function MineTable({
  rows,
  timeZone,
}: {
  rows: AvailabilityRequest[];
  timeZone: string;
}) {
  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "window",
            header: "When",
            headerClassName: "w-[14rem]",
            render: (req) => (
              <WindowCell
                start={req.startTime}
                end={req.endTime}
                timeZone={timeZone}
              />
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
          title: windowSummary(req.startTime, req.endTime, timeZone),
          subtitle: req.reason || undefined,
          footer: <StatusBadge status={req.status} kind="request" />,
        })}
      />
    </SurfaceCard>
  );
}

export async function TimeOffPanel({ orgId, canSubmit, canReview }: Props) {
  const [timeZone, mine, pending, approved] = await Promise.all([
    getOrgTimeZone(orgId),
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
            <PendingTable rows={pending} timeZone={timeZone} />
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
            <ApprovedTable rows={approved} timeZone={timeZone} />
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
            <MineTable rows={mine} timeZone={timeZone} />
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
