import Link from "next/link";
import { acceptDraftJob, denyDraftJob } from "@/lib/actions/jobs";
import { markClientNoteRead } from "@/lib/actions/client-notes";
import {
  approveInventoryRequest,
  denyInventoryRequest,
} from "@/lib/actions/inventory-requests";
import type { NotificationItem } from "@/lib/actions/notifications";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { AttentionKindBadge } from "@/components/ui/attention-kind-badge";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

const DETAIL_SEP = " · ";
const INBOX_HREF = "/dashboard/notifications";

/** Distinguishing name first; kind stays on the badge. */
function inboxLines(item: NotificationItem): {
  primary: string;
  secondary: string;
} {
  if (item.kind === "client_note") {
    return { primary: item.title, secondary: item.detail };
  }

  const idx = item.detail.indexOf(DETAIL_SEP);
  if (idx === -1) {
    return { primary: item.detail || item.title, secondary: item.title };
  }

  const head = item.detail.slice(0, idx);
  const tail = item.detail.slice(idx + DETAIL_SEP.length);

  if (item.kind === "quote_pending" || item.kind === "quote_response") {
    return { primary: tail, secondary: `${head} · ${item.title}` };
  }

  if (item.kind === "inventory_request") {
    const typeBit = item.title.includes(DETAIL_SEP)
      ? item.title.slice(item.title.indexOf(DETAIL_SEP) + DETAIL_SEP.length)
      : item.title;
    return { primary: head, secondary: `${tail} · ${typeBit}` };
  }

  if (item.kind === "assignment") {
    const roleBit = item.title.startsWith("Assigned · ")
      ? item.title.slice("Assigned · ".length)
      : item.title;
    return { primary: head, secondary: `${tail} · ${roleBit}` };
  }

  return { primary: head, secondary: tail };
}

function itemHref(item: NotificationItem): string | undefined {
  if (!item.href || item.href === INBOX_HREF) return undefined;
  return item.href;
}

function inboxActions(
  item: NotificationItem,
  opts: { canManager: boolean; canInventory: boolean; showActions: boolean }
) {
  const draftJobId =
    item.kind === "draft_request" ? item.id.replace(/^draft:/, "") : null;
  const invId =
    item.kind === "inventory_request" ? item.inventoryRequestId : null;
  const noteId = item.kind === "client_note" ? item.clientNoteId : null;

  if (opts.showActions && draftJobId && opts.canManager) {
    return (
      <div className="inline-flex items-center gap-2">
        <form action={acceptDraftJob}>
          <input type="hidden" name="id" value={draftJobId} />
          <button
            type="submit"
            className="text-xs font-medium text-[var(--ink)] hover:underline"
          >
            Accept
          </button>
        </form>
        <form action={denyDraftJob}>
          <input type="hidden" name="id" value={draftJobId} />
          <ConfirmSubmitButton
            message="Deny this client job request? They will see it as denied."
            className="text-xs font-medium text-[var(--danger)] hover:underline"
          >
            Deny
          </ConfirmSubmitButton>
        </form>
      </div>
    );
  }
  if (opts.showActions && noteId && opts.canManager) {
    return (
      <form action={markClientNoteRead}>
        <input type="hidden" name="id" value={noteId} />
        <button
          type="submit"
          className="text-xs font-medium text-[var(--ink)] hover:underline"
        >
          Mark read
        </button>
      </form>
    );
  }
  if (opts.showActions && invId && opts.canInventory) {
    return (
      <div className="inline-flex items-center gap-2">
        <form action={approveInventoryRequest}>
          <input type="hidden" name="id" value={invId} />
          <button
            type="submit"
            className="text-xs font-medium text-[var(--ink)] hover:underline"
          >
            Approve
          </button>
        </form>
        <form action={denyInventoryRequest}>
          <input type="hidden" name="id" value={invId} />
          <ConfirmSubmitButton
            message="Deny this inventory request? The client will see it as denied."
            className="text-xs font-medium text-[var(--danger)] hover:underline"
          >
            Deny
          </ConfirmSubmitButton>
        </form>
      </div>
    );
  }

  const href = itemHref(item);
  if (!href) return null;
  return (
    <Link href={href} className="lp-link-quiet">
      View →
    </Link>
  );
}

type Props = {
  items: NotificationItem[];
  timeZone: string;
  emptyMessage?: string;
  showActions: boolean;
  canManager: boolean;
  canInventory: boolean;
  rowHref?: (item: NotificationItem) => string | undefined;
};

export function NotificationsInboxTable({
  items,
  timeZone,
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
      render: (item: NotificationItem) => {
        const lines = inboxLines(item);
        const href = itemHref(item);
        const cell = (
          <TwoLineCell primary={lines.primary} secondary={lines.secondary} />
        );
        return href ? (
          <Link href={href} className="block hover:underline">
            {cell}
          </Link>
        ) : (
          cell
        );
      },
    },
    {
      id: "when",
      header: "When",
      headerClassName: "w-[8.5rem]",
      align: "right" as const,
      cellClassName: "app-table-meta whitespace-nowrap tabular-nums",
      render: (item: NotificationItem) => (
        <time
          dateTime={item.createdAt.toISOString()}
          title={formatJobDateTime(item.createdAt, timeZone)}
        >
          {formatScannableWhen(item.createdAt, timeZone)}
        </time>
      ),
    },
    {
      id: "action",
      header: "",
      headerClassName: "w-[10rem]",
      align: "right" as const,
      render: (item: NotificationItem) => inboxActions(item, actionOpts),
    },
  ];

  return (
    <SurfaceCard>
      <DataTable
        columns={columns}
        rows={items}
        getRowKey={(item) => item.id}
        rowHref={rowHref}
        mobileCard={(item) => {
          const lines = inboxLines(item);
          const href = itemHref(item);
          // Tappable cards cannot also wrap a View link (nested <a>).
          const cardHref =
            showActions || !href ? undefined : (rowHref?.(item) ?? href);
          return {
            topStart: <AttentionKindBadge kind={item.kind} />,
            topEnd: (
              <time
                dateTime={item.createdAt.toISOString()}
                title={formatJobDateTime(item.createdAt, timeZone)}
                className="tabular-nums"
              >
                {formatScannableWhen(item.createdAt, timeZone)}
              </time>
            ),
            title: lines.primary,
            subtitle: lines.secondary,
            footer: cardHref ? undefined : inboxActions(item, actionOpts),
            href: cardHref,
          };
        }}
      />
    </SurfaceCard>
  );
}
