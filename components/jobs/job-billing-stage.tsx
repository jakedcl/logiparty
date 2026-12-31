import Link from "next/link";
import { JobPanel } from "@/components/jobs/job-panel";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import { StatusBadge } from "@/components/ui/status-badge";
import { addLaborFromActualHoursToDraftInvoice } from "@/lib/actions/crew-hours-billing";
import { createInvoiceFromJob, type JobInvoiceRow } from "@/lib/actions/invoices";
import {
  updateJobAssignmentActualHours,
  type JobAssignmentView,
} from "@/lib/actions/job-crew";
import { addMissingDamagedToDraftInvoice } from "@/lib/actions/job-return-checkin";
import { formatCents } from "@/lib/commercial/money";
import { assignmentPhaseLabel, assignmentRoleLabel } from "@/lib/format/assignment";
import { sumActualHours } from "@/lib/jobs/crew-actual-hours";
import { countPieces, type StageLine } from "@/lib/jobs/stages";

function formatHours(n: number): string {
  return n.toFixed(2).replace(/\.?0+$/, "");
}

/** Billing stage: invoices for this job and what can still be added to one. */
export function JobBillingStage({
  orgId,
  jobId,
  quoteId,
  invoices,
  crew,
  lines,
}: {
  orgId: string;
  jobId: string;
  quoteId: string | null;
  invoices: JobInvoiceRow[];
  crew: JobAssignmentView[];
  lines: readonly StageLine[];
}) {
  const hours = sumActualHours(crew);
  const { missing, damaged } = countPieces(lines);
  const lost = [
    missing > 0 ? `${missing} missing` : "",
    damaged > 0 ? `${damaged} damaged` : "",
  ]
    .filter(Boolean)
    .join(" and ");

  return (
    <div className="lp-job-stack">
      <JobPanel
        id="job-invoices"
        title={invoices.length === 0 ? "No invoice yet" : "Invoices"}
        action={
          <form action={createInvoiceFromJob.bind(null, orgId, jobId)}>
            <Button
              type="submit"
              size="sm"
              variant={invoices.length === 0 ? "default" : "outline"}
            >
              Create invoice
            </Button>
          </form>
        }
      >
        {invoices.length === 0 ? (
          <p className="lp-rows-empty">
            {quoteId
              ? "A new invoice starts with the lines from the linked quote."
              : "A new invoice starts empty. Add its lines on the invoice."}
          </p>
        ) : (
          <PlainRows>
            {invoices.map((invoice) => (
              <PlainRow
                key={invoice.id}
                title={
                  <Link
                    href={`/dashboard/invoices/${invoice.id}`}
                    className="hover:underline"
                  >
                    {invoice.invoiceNumber}
                  </Link>
                }
                detail={<StatusBadge status={invoice.status} kind="invoice" />}
                aside={
                  <>
                    <span className="lp-row-aside-main tabular-nums">
                      {formatCents(invoice.totalCents, invoice.currency)}
                    </span>
                    {invoice.amountPaidCents > 0 ? (
                      <span className="lp-row-detail tabular-nums">
                        {formatCents(invoice.amountPaidCents, invoice.currency)}{" "}
                        paid
                      </span>
                    ) : null}
                  </>
                }
              />
            ))}
          </PlainRows>
        )}
      </JobPanel>

      {lost ? (
        <JobPanel id="job-losses" title="Missing and damaged">
          <div className="lp-job-footer">
            <p className="text-sm text-[var(--ink)]">
              {lost}. Prices are set on the invoice.
            </p>
            <form action={addMissingDamagedToDraftInvoice}>
              <input type="hidden" name="jobId" value={jobId} />
              <Button type="submit" size="sm" variant="outline">
                Add to draft invoice
              </Button>
            </form>
          </div>
        </JobPanel>
      ) : null}

      <JobPanel
        id="job-hours"
        title={hours > 0 ? `${formatHours(hours)} crew hours` : "Crew hours"}
      >
        {crew.length === 0 ? (
          <p className="lp-rows-empty">
            No crew on this job, so there are no hours to bill.
          </p>
        ) : (
          <PlainRows>
            {crew.map((row) => (
              <PlainRow
                key={row.id}
                title={row.userLabel}
                detail={`${assignmentPhaseLabel(row.phase)}, ${assignmentRoleLabel(row.assignedRole)}`}
                aside={
                  <form
                    action={updateJobAssignmentActualHours}
                    className="flex items-center gap-2"
                  >
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="jobId" value={jobId} />
                    <input
                      name="actualHours"
                      type="number"
                      min={0}
                      max={999.99}
                      step={0.25}
                      defaultValue={row.actualHours ?? ""}
                      placeholder="Hours"
                      aria-label={`Actual hours for ${row.userLabel}, ${assignmentPhaseLabel(row.phase)}`}
                      className="w-24 rounded border border-[var(--line)] px-2 py-1.5 text-sm tabular-nums"
                    />
                    <Button type="submit" variant="outline" size="sm">
                      Save
                    </Button>
                  </form>
                }
              />
            ))}
          </PlainRows>
        )}
        {hours > 0 ? (
          <form
            action={addLaborFromActualHoursToDraftInvoice}
            className="lp-job-footer"
          >
            <input type="hidden" name="jobId" value={jobId} />
            <p className="lp-row-detail">Uses your rate card for each role.</p>
            <Button type="submit" size="sm" variant="outline">
              Add labor to draft invoice
            </Button>
          </form>
        ) : null}
      </JobPanel>
    </div>
  );
}
