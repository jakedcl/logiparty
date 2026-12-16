"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { StorageBillingCandidateRow } from "@/lib/actions/storage-billing";
import {
  generateStorageDraftInvoice,
  upsertClientStorageRates,
} from "@/lib/actions/storage-billing";
import { formatCents } from "@/lib/commercial/money";
import { formatStorageBillingMonthLabel } from "@/lib/commercial/storage-billing";

type Props = {
  orgId: string;
  billingMonth: string;
  candidates: StorageBillingCandidateRow[];
};

export function StorageBillingPanel({ orgId, billingMonth, candidates }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const monthLabel = formatStorageBillingMonthLabel(billingMonth);
  const billable = candidates.filter((c) => c.hasRates);

  return (
    <div className="space-y-8">
      <form
        className="flex flex-wrap items-end gap-3 rounded-lg border border-[var(--border-subtle)] p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const month = String(fd.get("month") ?? billingMonth);
          router.push(
            `/dashboard/invoices/storage?month=${encodeURIComponent(month)}`
          );
        }}
      >
        <div>
          <label
            htmlFor="storage-billing-month"
            className="block text-xs font-medium text-[var(--muted)] mb-1"
          >
            Billing month
          </label>
          <input
            id="storage-billing-month"
            name="month"
            type="month"
            defaultValue={billingMonth}
            className="lp-input"
            required
          />
        </div>
        <button type="submit" className="lp-button-secondary text-sm">
          Preview {monthLabel}
        </button>
      </form>

      {message ? (
        <p className="text-sm text-[var(--muted)]" role="status">
          {message}
        </p>
      ) : null}

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Storage rates by client</h2>
          <p className="text-xs text-[var(--muted)]">
            Monthly flat facility fee and/or per-unit rate multiplied by total
            stored quantity (sum of client inventory catalog quantities).
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[var(--muted)] border-b">
                <th className="text-left py-2 pr-4">Client</th>
                <th className="text-left py-2 pr-4">Flat / month</th>
                <th className="text-left py-2 pr-4">Per unit / month</th>
                <th className="text-left py-2">Saved</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((row) => (
                <tr
                  key={row.clientCompanyId}
                  className="border-b border-[var(--border-subtle)]"
                >
                  <td className="py-2 pr-4 font-medium">{row.clientName}</td>
                  <td colSpan={2} className="py-2">
                    <form
                      action={(fd) => {
                        startTransition(async () => {
                          setMessage(null);
                          try {
                            await upsertClientStorageRates(
                              orgId,
                              row.clientCompanyId,
                              fd
                            );
                            setMessage(`Saved rates for ${row.clientName}.`);
                            router.refresh();
                          } catch (err) {
                            setMessage(
                              err instanceof Error
                                ? err.message
                                : "Could not save rates"
                            );
                          }
                        });
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        name="monthlyFlat"
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        defaultValue={
                          row.monthlyFlatCents > 0
                            ? (row.monthlyFlatCents / 100).toFixed(2)
                            : ""
                        }
                        className="lp-input w-28 text-xs"
                        aria-label={`${row.clientName} monthly flat fee`}
                      />
                      <input
                        name="monthlyPerUnit"
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        defaultValue={
                          row.monthlyPerUnitCents > 0
                            ? (row.monthlyPerUnitCents / 100).toFixed(2)
                            : ""
                        }
                        className="lp-input w-28 text-xs"
                        aria-label={`${row.clientName} per-unit fee`}
                      />
                      <button
                        type="submit"
                        disabled={pending}
                        className="lp-button-secondary text-xs"
                      >
                        Save
                      </button>
                    </form>
                  </td>
                  <td className="py-2 text-xs text-[var(--muted)]">
                    {row.hasRates ? "Configured" : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold">
            Draft invoices for {monthLabel}
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Generates a draft invoice only — review and send from the invoice
            editor. Running twice for the same client and month is safe.
          </p>
        </div>
        {billable.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">
            Set a flat or per-unit rate above to see billing candidates.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[var(--muted)] border-b">
                <th className="text-left py-2">Client</th>
                <th className="text-right py-2">Stored units</th>
                <th className="text-right py-2">Preview total</th>
                <th className="text-right py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {billable.map((row) => (
                <tr
                  key={row.clientCompanyId}
                  className="border-b border-[var(--border-subtle)]"
                >
                  <td className="py-2">{row.clientName}</td>
                  <td className="py-2 text-right tabular-nums">
                    {row.storedUnitCount}
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    {formatCents(row.chargeCents)}
                  </td>
                  <td className="py-2 text-right">
                    {row.existingInvoiceId ? (
                      <span className="inline-flex items-center gap-2 justify-end">
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-600">
                          Already drafted
                        </span>
                        <Link
                          href={`/dashboard/invoices/${row.existingInvoiceId}`}
                          className="lp-link-quiet"
                        >
                          Open invoice
                        </Link>
                      </span>
                    ) : row.chargeCents > 0 ? (
                      <button
                        type="button"
                        disabled={pending}
                        className="lp-button-primary text-xs"
                        onClick={() => {
                          startTransition(async () => {
                            setMessage(null);
                            try {
                              const result = await generateStorageDraftInvoice(
                                orgId,
                                row.clientCompanyId,
                                billingMonth
                              );
                              if (result.created) {
                                setMessage(
                                  `Draft invoice created for ${row.clientName}.`
                                );
                              } else {
                                setMessage(
                                  `Invoice already exists for ${row.clientName}.`
                                );
                              }
                              router.push(
                                `/dashboard/invoices/${result.invoiceId}`
                              );
                            } catch (err) {
                              setMessage(
                                err instanceof Error
                                  ? err.message
                                  : "Could not generate draft"
                              );
                            }
                          });
                        }}
                      >
                        Generate draft
                      </button>
                    ) : (
                      <span className="text-xs text-[var(--muted)]">
                        No charge
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}