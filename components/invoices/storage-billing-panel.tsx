"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { UnbilledHandlingReceiptRow } from "@/lib/actions/handling-billing";
import { addHandlingToDraftInvoice } from "@/lib/actions/handling-billing";
import type { StorageBillingCandidateRow } from "@/lib/actions/storage-billing";
import {
  generateStorageDraftInvoice,
  upsertClientStorageRates,
} from "@/lib/actions/storage-billing";
import { formatCents } from "@/lib/commercial/money";
import { formatStorageBillingMonthLabel } from "@/lib/commercial/storage-billing";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

type UnbilledClient = {
  clientCompanyId: string;
  clientName: string;
  receipts: UnbilledHandlingReceiptRow[];
};

type Props = {
  orgId: string;
  billingMonth: string;
  candidates: StorageBillingCandidateRow[];
  unbilledHandlingByClient: UnbilledClient[];
};

function ratesSummary(row: StorageBillingCandidateRow): string {
  const parts = [
    row.monthlyFlatCents > 0
      ? `${(row.monthlyFlatCents / 100).toFixed(2)} flat`
      : null,
    row.monthlyPerUnitCents > 0
      ? `${(row.monthlyPerUnitCents / 100).toFixed(2)} / unit`
      : null,
    row.handlingPerReceiptCents > 0
      ? `${(row.handlingPerReceiptCents / 100).toFixed(2)} / receipt`
      : null,
    row.handlingPerPieceCents > 0
      ? `${(row.handlingPerPieceCents / 100).toFixed(2)} / piece`
      : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "No rates yet";
}

export function StorageBillingPanel({
  orgId,
  billingMonth,
  candidates,
  unbilledHandlingByClient,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const monthLabel = formatStorageBillingMonthLabel(billingMonth);
  const billable = candidates.filter((c) => c.hasRates);
  const clientsWithUnbilledHandling = unbilledHandlingByClient.filter(
    (c) => c.receipts.length > 0
  );

  function saveRates(row: StorageBillingCandidateRow, fd: FormData) {
    startTransition(async () => {
      setMessage(null);
      try {
        await upsertClientStorageRates(orgId, row.clientCompanyId, fd);
        setMessage(`Saved rates for ${row.clientName}.`);
        router.refresh();
      } catch (err) {
        setMessage(
          err instanceof Error ? err.message : "Could not save rates"
        );
      }
    });
  }

  function generateDraft(row: StorageBillingCandidateRow) {
    startTransition(async () => {
      setMessage(null);
      try {
        const result = await generateStorageDraftInvoice(
          orgId,
          row.clientCompanyId,
          billingMonth
        );
        if (result.created) {
          setMessage(`Draft invoice created for ${row.clientName}.`);
        } else {
          setMessage(`Invoice already exists for ${row.clientName}.`);
        }
        router.push(`/dashboard/invoices/${result.invoiceId}`);
      } catch (err) {
        setMessage(
          err instanceof Error ? err.message : "Could not generate draft"
        );
      }
    });
  }

  function ratesForm(row: StorageBillingCandidateRow) {
    return (
      <form
        action={(fd) => saveRates(row, fd)}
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
          className="lp-input !w-28 shrink-0 text-xs tabular-nums"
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
          className="lp-input !w-28 shrink-0 text-xs tabular-nums"
          aria-label={`${row.clientName} per-unit fee`}
        />
        <input
          name="handlingPerReceipt"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          defaultValue={
            row.handlingPerReceiptCents > 0
              ? (row.handlingPerReceiptCents / 100).toFixed(2)
              : ""
          }
          className="lp-input !w-28 shrink-0 text-xs tabular-nums"
          aria-label={`${row.clientName} handling per receipt`}
        />
        <input
          name="handlingPerPiece"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          defaultValue={
            row.handlingPerPieceCents > 0
              ? (row.handlingPerPieceCents / 100).toFixed(2)
              : ""
          }
          className="lp-input !w-28 shrink-0 text-xs tabular-nums"
          aria-label={`${row.clientName} handling per piece`}
        />
        <button
          type="submit"
          disabled={pending}
          className="lp-button-secondary text-xs"
        >
          Save
        </button>
      </form>
    );
  }

  function draftAction(row: StorageBillingCandidateRow) {
    if (row.existingInvoiceId) {
      return (
        <span className="inline-flex items-center gap-2 justify-end">
          <span className="app-table-meta">Already drafted</span>
          <Link
            href={`/dashboard/invoices/${row.existingInvoiceId}`}
            className="lp-link-quiet"
          >
            Open invoice
          </Link>
        </span>
      );
    }
    if (row.chargeCents > 0) {
      return (
        <button
          type="button"
          disabled={pending}
          className="lp-button-primary text-xs"
          onClick={() => generateDraft(row)}
        >
          Generate draft
        </button>
      );
    }
    return <span className="app-table-meta">No charge</span>;
  }

  return (
    <div className="space-y-8">
      <form
        className="flex flex-wrap items-end gap-3"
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
            className="mb-1 block text-xs font-medium text-[var(--ink-3)]"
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
        <p className="app-table-meta" role="status">
          {message}
        </p>
      ) : null}

      <section className="space-y-3">
        <div>
          <h2 className="app-section-label">Storage &amp; handling rates</h2>
          <p className="app-table-meta mt-1">
            Storage: monthly flat and/or per stored unit. Handling: flat per
            inbound receipt and/or per piece received (see receiving log).
          </p>
        </div>
        {candidates.length === 0 ? (
          <p className="app-empty">No client companies yet.</p>
        ) : (
          <SurfaceCard>
            <DataTable
              columns={[
                {
                  id: "client",
                  header: "Client",
                  headerClassName: "w-[9rem]",
                  render: (row) => (
                    <span className="font-medium text-[var(--ink)]">
                      {row.clientName}
                    </span>
                  ),
                },
                {
                  id: "rates",
                  header: "Rates (flat / unit / receipt / piece)",
                  render: (row) => ratesForm(row),
                },
                {
                  id: "saved",
                  header: "Saved",
                  headerClassName: "w-[6rem]",
                  cellClassName: "app-table-meta",
                  render: (row) =>
                    row.hasRates || row.hasHandlingRates ? "Configured" : "—",
                },
              ]}
              rows={candidates}
              getRowKey={(row) => row.clientCompanyId}
              emptyMessage="No client companies yet."
              mobileCard={(row) => ({
                title: row.clientName,
                subtitle: ratesSummary(row),
                footer: ratesForm(row),
              })}
            />
          </SurfaceCard>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="app-section-label">
            Draft invoices for {monthLabel}
          </h2>
          <p className="app-table-meta mt-1">
            Generates a draft invoice only — review and send from the invoice
            editor. Running twice for the same client and month is safe.
          </p>
        </div>
        {billable.length === 0 ? (
          <p className="app-empty">
            Set a flat or per-unit rate above to see billing candidates.
          </p>
        ) : (
          <SurfaceCard>
            <DataTable
              columns={[
                {
                  id: "client",
                  header: "Client",
                  render: (row) => row.clientName,
                },
                {
                  id: "units",
                  header: "Stored units",
                  align: "right",
                  headerClassName: "w-[6rem]",
                  cellClassName: "app-table-meta tabular-nums",
                  render: (row) => row.storedUnitCount,
                },
                {
                  id: "total",
                  header: "Preview total",
                  align: "right",
                  headerClassName: "w-[7rem]",
                  cellClassName: "tabular-nums font-medium",
                  render: (row) => formatCents(row.chargeCents),
                },
                {
                  id: "action",
                  header: "Action",
                  align: "right",
                  headerClassName: "w-[11rem]",
                  render: (row) => draftAction(row),
                },
              ]}
              rows={billable}
              getRowKey={(row) => row.clientCompanyId}
              mobileCard={(row) => ({
                topEnd: (
                  <span className="tabular-nums text-xs font-medium">
                    {formatCents(row.chargeCents)}
                  </span>
                ),
                title: row.clientName,
                subtitle: `${row.storedUnitCount} stored units`,
                footer: draftAction(row),
              })}
            />
          </SurfaceCard>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="app-section-label">Unbilled receiving (handling)</h2>
          <p className="app-table-meta mt-1">
            Adds fee lines to an existing draft invoice for the client, or creates
            a new draft. Receipts already on an invoice show as billed in the
            receiving log.
          </p>
        </div>
        {clientsWithUnbilledHandling.length === 0 ? (
          <p className="app-empty">
            No unbilled receipts with a positive handling charge. Configure handling
            rates and record inbound receipts first.
          </p>
        ) : (
          <div className="space-y-6">
            {clientsWithUnbilledHandling.map((client) => (
              <SurfaceCard key={client.clientCompanyId} className="p-4 space-y-3">
                <h3 className="text-sm font-medium text-[var(--ink)]">
                  {client.clientName}
                </h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const fd = new FormData(form);
                    const receiptIds = fd.getAll("receiptId").map(String);
                    startTransition(async () => {
                      setMessage(null);
                      try {
                        const result = await addHandlingToDraftInvoice(
                          orgId,
                          client.clientCompanyId,
                          receiptIds
                        );
                        setMessage(
                          `Added ${result.linesAdded} handling line${result.linesAdded === 1 ? "" : "s"} to draft invoice.`
                        );
                        router.push(
                          `/dashboard/invoices/${result.invoiceId}`
                        );
                      } catch (err) {
                        setMessage(
                          err instanceof Error
                            ? err.message
                            : "Could not add handling fees"
                        );
                      }
                    });
                  }}
                  className="space-y-2"
                >
                  <ul className="space-y-1 text-sm">
                    {client.receipts.map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            name="receiptId"
                            value={r.id}
                            defaultChecked
                          />
                          <TwoLineCell
                            primary={`${r.itemSku} — ${r.quantityReceived} pcs`}
                            secondary={formatCents(r.chargeCents)}
                          />
                        </label>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="submit"
                    disabled={pending}
                    className="lp-button-primary text-xs"
                  >
                    Add handling to invoice
                  </button>
                </form>
              </SurfaceCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
