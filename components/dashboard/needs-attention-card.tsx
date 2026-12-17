import Link from "next/link";
import type { NotificationItem } from "@/lib/actions/notifications";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import {
  AttentionKindBadge,
  attentionKindLabel,
} from "@/components/ui/attention-kind-badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard, SurfaceCardHeader } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function actionFor(item: NotificationItem): {
  label: string;
  href: string;
  variant?: "default" | "quiet";
} {
  switch (item.kind) {
    case "draft_request":
      return { label: "Review", href: item.href, variant: "default" };
    case "client_note":
      return { label: "Confirm", href: "/dashboard/notifications", variant: "quiet" };
    case "inventory_request":
      return { label: "Open", href: item.href, variant: "quiet" };
    case "assignment":
      return { label: "Open", href: item.href, variant: "quiet" };
    case "quote_pending":
    case "quote_response":
      return { label: "Open", href: item.href, variant: "quiet" };
  }
}

type Props = {
  items: NotificationItem[];
  totalCount: number;
  limit: number;
};

export function NeedsAttentionCard({ items, totalCount, limit }: Props) {
  const truncated = totalCount > limit;

  return (
    <section className="space-y-3">
      <SurfaceCard>
        <SurfaceCardHeader>
          <h2 className="text-[13.5px] font-semibold text-[var(--ink)]">
            Needs attention
          </h2>
          {totalCount > 0 ? (
            <span className="text-xs text-[var(--ink-3)]">
              {truncated ? `Latest ${limit} of ${totalCount}` : totalCount}
            </span>
          ) : null}
          <Link
            href="/dashboard/notifications"
            className="ml-auto text-xs font-medium text-[var(--primary-text,var(--primary))]"
          >
            View all →
          </Link>
        </SurfaceCardHeader>

        {items.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[var(--ink-3)]">Nothing pending.</p>
        ) : (
          <DataTable
            columns={[
              {
                id: "type",
                header: "Type",
                headerClassName: "w-[7.5rem]",
                render: (item) => <AttentionKindBadge kind={item.kind} />,
              },
              {
                id: "item",
                header: "Item",
                render: (item) => (
                  <TwoLineCell primary={item.title} secondary={item.detail} />
                ),
              },
              {
                id: "when",
                header: "When",
                headerClassName: "w-[8.5rem]",
                align: "right",
                cellClassName: "text-xs text-[var(--ink-2)] whitespace-nowrap",
                render: (item) => (
                  <time dateTime={item.createdAt.toISOString()} title={formatJobDateTime(item.createdAt)}>
                    {formatScannableWhen(item.createdAt)}
                  </time>
                ),
              },
              {
                id: "action",
                header: "",
                headerClassName: "w-[6.5rem]",
                align: "right",
                render: (item) => {
                  const action = actionFor(item);
                  return (
                    <div className="lp-row-actions">
                      <Button
                        asChild
                        variant={action.variant === "default" ? "default" : "outline"}
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                      >
                        <Link href={action.href}>{action.label}</Link>
                      </Button>
                    </div>
                  );
                },
              },
            ]}
            rows={items}
            getRowKey={(item) => item.id}
            mobileCard={(item) => {
              const action = actionFor(item);
              return {
                topStart: <AttentionKindBadge kind={item.kind} />,
                topEnd: (
                  <time dateTime={item.createdAt.toISOString()} title={formatJobDateTime(item.createdAt)}>
                    {formatScannableWhen(item.createdAt)}
                  </time>
                ),
                title: item.title,
                subtitle: item.detail,
                footer: (
                  <Button
                    asChild
                    variant={action.variant === "default" ? "default" : "outline"}
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                  >
                    <Link href={action.href}>{action.label}</Link>
                  </Button>
                ),
                href: action.href,
              };
            }}
          />
        )}
      </SurfaceCard>
    </section>
  );
}

export { attentionKindLabel };