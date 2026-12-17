"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { ClientInventoryReceiptView } from "@/lib/actions/client-inventory-receiving";
import { addSingleReceiptHandlingToInvoice } from "@/lib/actions/handling-billing";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export function ClientInventoryReceiptsList({
  receipts,
  showReceiver = true,
  orgId,
  canBillHandling = false,
}: {
  receipts: ClientInventoryReceiptView[];
  showReceiver?: boolean;
  orgId?: string;
  canBillHandling?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (receipts.length === 0) {
    return (
      <p className="text-sm text-neutral-500 py-2">No inbound receipts yet.</p>
    );
  }

  const billCol = canBillHandling && orgId;

  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "when",
            header: "When",
            headerClassName: "w-[8.5rem]",
            cellClassName: "text-sm text-neutral-600 whitespace-nowrap tabular-nums",
            render: (r) => (
              <time
                dateTime={new Date(r.createdAt).toISOString()}
                title={formatJobDateTime(r.createdAt)}
              >
                {formatScannableWhen(r.createdAt)}
              </time>
            ),
          },
          {
            id: "item",
            header: "Item",
            render: (r) => (
              <TwoLineCell
                primary={r.itemName}
                secondary={
                  <span className="font-mono text-[11px]">{r.itemSku}</span>
                }
              />
            ),
          },
          {
            id: "qty",
            header: "Qty",
            headerClassName: "w-[4rem]",
            align: "right",
            cellClassName: "tabular-nums",
            render: (r) => r.quantityReceived,
          },
          {
            id: "carrier",
            header: "Carrier",
            render: (r) => r.carrier?.trim() || "—",
          },
          {
            id: "condition",
            header: "Condition",
            cellClassName: "max-w-[12rem] text-sm",
            render: (r) => (
              <>
                {r.conditionNotes?.trim() || "—"}
                {r.weightLbs != null && r.weightLbs !== "" ? (
                  <span className="block text-xs text-neutral-400 tabular-nums">
                    {r.weightLbs} lbs
                  </span>
                ) : null}
              </>
            ),
          },
          ...(showReceiver
            ? [
                {
                  id: "receiver",
                  header: "Received by",
                  headerClassName: "w-[8rem]",
                  cellClassName: "text-sm whitespace-nowrap",
                  render: (r: ClientInventoryReceiptView) => r.receivedByName,
                },
              ]
            : []),
          {
            id: "photos",
            header: "Photos",
            render: (r) => (
              <ul className="flex flex-wrap gap-2">
                {r.photos.map((p) =>
                  p.downloadUrl ? (
                    <li key={p.id}>
                      <a
                        href={p.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-neutral-800 underline underline-offset-2"
                      >
                        {p.fileName}
                      </a>
                    </li>
                  ) : (
                    <li key={p.id} className="text-xs text-neutral-400">
                      {p.fileName}
                    </li>
                  )
                )}
              </ul>
            ),
          },
          ...(billCol
            ? [
                {
                  id: "billing",
                  header: "Billing",
                  headerClassName: "w-[9rem]",
                  render: (r: ClientInventoryReceiptView) =>
                    r.handlingInvoiceId ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
                          Billed
                        </span>
                        <Link
                          href={`/dashboard/invoices/${r.handlingInvoiceId}`}
                          className="text-xs underline underline-offset-2 text-neutral-800"
                        >
                          Invoice
                        </Link>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={pending}
                        className="lp-button-secondary text-xs"
                        onClick={() => {
                          startTransition(async () => {
                            try {
                              const result =
                                await addSingleReceiptHandlingToInvoice(
                                  orgId!,
                                  r.id
                                );
                              router.push(
                                `/dashboard/invoices/${result.invoiceId}`
                              );
                            } catch (err) {
                              window.alert(
                                err instanceof Error
                                  ? err.message
                                  : "Could not add handling fee"
                              );
                            }
                          });
                        }}
                      >
                        Add handling to invoice
                      </button>
                    ),
                },
              ]
            : []),
        ]}
        rows={receipts}
        getRowKey={(r) => r.id}
        mobileCard={(r) => ({
          topEnd: (
            <time
              dateTime={new Date(r.createdAt).toISOString()}
              className="tabular-nums"
              title={formatJobDateTime(r.createdAt)}
            >
              {formatScannableWhen(r.createdAt)}
            </time>
          ),
          title: r.itemName,
          subtitle: `${r.itemSku} · ${r.quantityReceived} pcs`,
        })}
      />
    </SurfaceCard>
  );
}