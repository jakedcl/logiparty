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
  timeZone,
  showReceiver = true,
  orgId,
  canBillHandling = false,
}: {
  receipts: ClientInventoryReceiptView[];
  timeZone: string;
  showReceiver?: boolean;
  orgId?: string;
  canBillHandling?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (receipts.length === 0) {
    return (
      <p className="app-empty">No inbound receipts yet.</p>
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
            cellClassName: "app-table-meta whitespace-nowrap tabular-nums",
            render: (r) => (
              <time
                dateTime={new Date(r.createdAt).toISOString()}
                title={formatJobDateTime(r.createdAt, timeZone)}
              >
                {formatScannableWhen(r.createdAt, timeZone)}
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
            cellClassName: "max-w-[12rem] text-[13px] text-[var(--ink-2)]",
            render: (r) => (
              <>
                {r.conditionNotes?.trim() || "—"}
                {r.weightLbs != null && r.weightLbs !== "" ? (
                  <span className="app-table-meta mt-0.5 block tabular-nums">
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
                  cellClassName: "app-table-meta whitespace-nowrap",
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
                        className="block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed R2 URLs or static demo seed photos */}
                        <img
                          src={p.downloadUrl}
                          alt={p.fileName}
                          className="h-10 w-10 rounded border border-[var(--line)] object-cover"
                        />
                      </a>
                    </li>
                  ) : (
                    <li key={p.id} className="app-table-meta">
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
                        <span className="app-table-meta rounded-full border border-[var(--line)] px-2 py-0.5">
                          Billed
                        </span>
                        <Link
                          href={`/dashboard/invoices/${r.handlingInvoiceId}`}
                          className="lp-link-quiet text-xs"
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
              title={formatJobDateTime(r.createdAt, timeZone)}
            >
              {formatScannableWhen(r.createdAt, timeZone)}
            </time>
          ),
          title: r.itemName,
          subtitle: `${r.itemSku} · ${r.quantityReceived} pcs`,
          footer:
            r.photos[0]?.downloadUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- signed R2 URLs or static demo seed photos
              <img
                src={r.photos[0].downloadUrl}
                alt=""
                className="h-10 w-10 rounded border border-[var(--line)] object-cover"
              />
            ) : undefined,
        })}
      />
    </SurfaceCard>
  );
}