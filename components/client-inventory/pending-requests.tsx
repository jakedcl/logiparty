import {
  approveInventoryRequest,
  denyInventoryRequest,
  type InventoryRequestView,
} from "@/lib/actions/inventory-requests";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function typeLabel(type: string): string {
  switch (type) {
    case "add":
      return "Add item";
    case "qty_change":
      return "Qty change";
    case "remove":
      return "Remove";
    default:
      return type;
  }
}

function requestDetail(req: InventoryRequestView): string {
  const name = req.itemName ?? req.proposedName ?? "Item";
  const sku = req.itemSku ?? req.proposedSku;
  const parts = [name];
  if (sku) parts.push(sku);
  if (req.type === "qty_change" && req.proposedQuantity != null) {
    parts.push(`qty ${req.itemQty ?? "?"} → ${req.proposedQuantity}`);
  } else if (req.type === "add" && req.proposedQuantity != null) {
    parts.push(`qty ${req.proposedQuantity}`);
  }
  return parts.join(" · ");
}

export function PendingInventoryRequestsPanel({
  requests,
}: {
  requests: InventoryRequestView[];
}) {
  if (requests.length === 0) {
    return (
      <p className="py-2 text-sm text-[var(--ink-3)]">
        No pending inventory requests.
      </p>
    );
  }

  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "type",
            header: "Type",
            headerClassName: "w-[6.5rem]",
            cellClassName: "text-[var(--ink-3)] whitespace-nowrap",
            render: (req) => typeLabel(req.type),
          },
          {
            id: "request",
            header: "Request",
            render: (req) => (
              <TwoLineCell
                primary={requestDetail(req)}
                secondary={`${req.requesterLabel}${req.clientName ? ` · ${req.clientName}` : ""}`}
              />
            ),
          },
          {
            id: "reason",
            header: "Reason",
            cellClassName: "text-[var(--ink-2)]",
            render: (req) => <p className="line-clamp-2">{req.reason}</p>,
          },
          {
            id: "actions",
            header: "",
            align: "right",
            headerClassName: "w-[9rem]",
            render: (req) => (
              <div className="flex flex-col items-end gap-2">
                <form action={approveInventoryRequest}>
                  <input type="hidden" name="id" value={req.id} />
                  <ConfirmSubmitButton
                    message="Approve this inventory request?"
                    variant="outline"
                    size="sm"
                  >
                    Approve
                  </ConfirmSubmitButton>
                </form>
                <form
                  action={denyInventoryRequest}
                  className="flex flex-col items-end gap-1"
                >
                  <input type="hidden" name="id" value={req.id} />
                  <input
                    name="reviewNote"
                    placeholder="Optional note"
                    className="lp-input w-36 py-1 text-xs"
                  />
                  <ConfirmSubmitButton
                    message="Deny this inventory request? The client will see it as denied."
                    variant="destructive"
                    size="sm"
                  >
                    Deny
                  </ConfirmSubmitButton>
                </form>
              </div>
            ),
          },
        ]}
        rows={requests}
        getRowKey={(req) => req.id}
        mobileCard={(req) => ({
          topStart: typeLabel(req.type),
          title: requestDetail(req),
          subtitle: `${req.requesterLabel}${req.clientName ? ` · ${req.clientName}` : ""}`,
          footer: req.reason,
        })}
      />
    </SurfaceCard>
  );
}