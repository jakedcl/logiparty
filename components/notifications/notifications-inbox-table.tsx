import Link from "next/link";
import { acceptDraftJob, denyDraftJob } from "@/lib/actions/jobs";
import { markClientNoteRead } from "@/lib/actions/client-notes";
import {
  approveInventoryRequest,
  denyInventoryRequest,
} from "@/lib/actions/inventory-requests";
import type { NotificationItem } from "@/lib/actions/notifications";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import {
  AttentionKindBadge,
} from "@/components/ui/attention-kind-badge";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function inboxActions(
  item: NotificationItem,
  opts: { canManager: boolean; canInventory: boolean; showActions: boolean }
) {
  if (!opts.showActions) return null;

  const draftJobId =
    item.kind === "draft_request" ? item.id.replace(/^draft:/, "") : null;
  const invId =
    item.kind === "inventory_request" ? item.inventoryRequestId : null;
  const noteId = item.kind === "client_note" ? item.clientNoteId : null;

  if (draftJobId && opts.canManager) {
    return (
      <div className="inline-flex items-center gap-2">
        <form action={acceptDraftJob}>
          <input type="hidden" name="id" value={draftJobId} />
          <button
            type="submit"
            className="text-xs font-medium text-neutral-900 hover:underline"
          >
            Accept
          </button>
        </form>
        <form action={denyDraftJob}>
          <input type="hidden" name="id" value={draftJobId} />
          <ConfirmSubmitButton
            message="Deny this client job request? They will see it as denied."
            className="text-xs font-medium text-red-600 hover:underline"
          >
            Deny
          </ConfirmSubmitButton>
        </form>
      </div>
    );
  }
  if (noteId && opts.canManager) {
    return (
      <form action={markClientNoteRead}>
        <input type="hidden" name="id" value={noteId} />
        <button
          type="submit"
          className="text-xs font-medium text-neutral-900 hover:underline"
        >
          Mark read
        </button>
      </form>
    );
  }
  if (invId && opts.canInventory) {
    return (
      <div className="inline-flex items-center gap-2">
        <form action={approveInventoryRequest}>
          <input type="hidden" name="id" value={invId} />
          <button
            type="submit"
            className="text-xs font-medium text-neutral-900 hover:underline"
          >
            Approve
          </button>
        </form>
        <form action={denyInventoryRequest}>
          <input type="hidden" name="id" value={invId} />
          <ConfirmSubmitButton
            message="Deny this inventory request? The client will see it as denied."
            className="text-xs font-medium text-red-600 hover:underline"
          >
            Deny
          </ConfirmSubmitButton>
        </form>
      </div>
    );
  }
  return (
    <Link
      href={item.href}
      className="text-xs text-neutral-400 hover:text-neutral-700"
    >
      View →
    </Link>
  );
}

type Props = {
  items: NotificationItem[];
  emptyMessage?: string;
  showActions: boolean;
  canManager: boolean;
  canInventory: boolean;
  rowHref?: (item: NotificationItem) => string | undefined;
};

export function NotificationsInboxTable({
  items,
  emptyMessage = "Nothing new right now.",
  showActions,
  canManager,
  canInventory,
  rowHref,
}: Props) {
  if (items.length === 0) {
    return (
      <p className="app-empty" role="status">
        {emptyMessage}
      </p>
    );
  }

  const actionOpts = { canManager, canInventory, showActions };

  const columns = [
    {
      id: "type",
      header: "Type",
      headerClassName: "w-[7.5rem]",
      render: (item: NotificationItem) => (
        <AttentionKindBadge kind={item.kind} />
      ),
    },
    {
      id: "item",
      header: "Item",
      render: (item: NotificationItem) =>
        item.kind === "client_note" ? (
          <TwoLineCell primary={item.title} secondary={item.detail} />
        ) : (
          <Link href={item.href} className="block hover:underline">
            <TwoLineCell primary={item.title} secondary={item.detail} />
          </Link>
        ),
    },
    {
      id: "when",
      header: "When",
      headerClassName: "w-[8.5rem]",
      align: "right" as const,
      cellClassName:
        "text-xs text-[var(--ink-2)] whitespace-nowrap tabular-nums",
      render: (item: NotificationItem) => (
        <time
          dateTime={item.createdAt.toISOString()}
          title={formatJobDateTime(item.createdAt)}
        >
          {formatScannableWhen(item.createdAt)}
        </time>
      ),
    },
    ...(showActions
      ? [
          {
            id: "action",
            header: "",
            headerClassName: "w-[10rem]",
            align: "right" as const,
            render: (item: NotificationItem) => inboxActions(item, actionOpts),
          },
        ]
      : []),
  ];

  return (
    <SurfaceCard>
      <DataTable
        columns={columns}
        rows={items}
        getRowKey={(item) => item.id}
        rowHref={rowHref}
        mobileCard={(item) => ({
          topStart: <AttentionKindBadge kind={item.kind} />,
          topEnd: (
            <time
              dateTime={item.createdAt.toISOString()}
              title={formatJobDateTime(item.createdAt)}
              className="tabular-nums"
            >
              {formatScannableWhen(item.createdAt)}
            </time>
          ),
          title: item.title,
          subtitle: item.detail,
          footer: inboxActions(item, actionOpts),
          href:
            showActions || item.kind === "client_note"
              ? undefined
              : (rowHref?.(item) ?? item.href),
        })}
      />
    </SurfaceCard>
  );
}