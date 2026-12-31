import Link from "next/link";
import type { NotificationItem } from "@/lib/actions/notifications";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import {
  AttentionKindBadge,
  attentionKindLabel,
} from "@/components/ui/attention-kind-badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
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

function AttentionWhenCell({ at, timeZone }: { at: Date; timeZone: string }) {
  return (
    <TwoLineCell
      primary={
        <time dateTime={at.toISOString()} title={formatJobDateTime(at, timeZone)}>
          {formatScannableWhen(at, timeZone)}
        </time>
      }
      primaryClassName="tabular-nums"
    />
  );
}

function AttentionItemCell({ item }: { item: NotificationItem }) {
  return (
    <div className="flex min-w-0 items-start gap-2">
      <TwoLineCell primary={item.title} secondary={item.detail} />
      <AttentionKindBadge kind={item.kind} className="mt-0.5 shrink-0" />
    </div>
  );
}

type Props = {
  timeZone: string;
  items: NotificationItem[];
  totalCount: number;
  limit: number;
};

export function NeedsAttentionCard({ items, totalCount, limit, timeZone }: Props) {
  const truncated = totalCount > limit;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="app-section-label">Needs attention</h2>
        {totalCount > 0 ? (
          <span className="lp-section-meta">
            {truncated ? `Latest ${limit} of ${totalCount}` : totalCount}
          </span>
        ) : null}
        <Link
          href="/dashboard/notifications"
          className="lp-link-quiet ml-auto"
        >
          View all →
        </Link>
      </div>

      <SurfaceCard>
        <DataTable
          columns={[
            {
              id: "when",
              header: "When",
              headerClassName: "w-[7.5rem]",
              cellClassName: "whitespace-nowrap",
              render: (item) => <AttentionWhenCell timeZone={timeZone} at={item.createdAt} />,
            },
            {
              id: "item",
              header: "Item",
              render: (item) => <AttentionItemCell item={item} />,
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
          emptyMessage="Nothing pending."
          mobileCard={(item) => {
            const action = actionFor(item);
            return {
              topStart: <AttentionKindBadge kind={item.kind} />,
              topEnd: (
                <time
                  dateTime={item.createdAt.toISOString()}
                  title={formatJobDateTime(item.createdAt, timeZone)}
                >
                  {formatScannableWhen(item.createdAt, timeZone)}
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
            };
          }}
        />
      </SurfaceCard>
    </section>
  );
}

export { attentionKindLabel };
