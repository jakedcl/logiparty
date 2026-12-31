import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import type { NotificationItem } from "@/lib/actions/notifications";
import { formatScannableWhen } from "@/lib/format/date";
import { inboxLines } from "@/lib/notifications/lines";

const LIMIT = 5;

/** Only what a client is waiting to hear back on. Quotes and assignments stay in Notifications. */
const CLIENT_KINDS: Partial<Record<NotificationItem["kind"], string>> = {
  draft_request: "Review",
  inventory_request: "Review",
  client_note: "Read",
};

type Props = {
  /** Null when the inbox failed to load. */
  items: NotificationItem[] | null;
  timeZone: string;
};

export function WaitingOnYou({ items, timeZone }: Props) {
  const waiting = items?.filter((item) => item.kind in CLIENT_KINDS) ?? [];

  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="lp-list-heading">
          {waiting.length > 0
            ? `${waiting.length} client request${waiting.length === 1 ? "" : "s"}`
            : "Client requests"}
        </h2>
        <Link
          href="/dashboard/notifications"
          className="lp-link-quiet shrink-0 text-[13px]"
        >
          All notifications
        </Link>
      </div>
      {items === null ? (
        <p className="lp-rows-empty" role="status">
          We couldn’t load client requests. Open Notifications to try again.
        </p>
      ) : waiting.length === 0 ? (
        <p className="lp-rows-empty">No clients are waiting on you.</p>
      ) : (
        <PlainRows>
          {waiting.slice(0, LIMIT).map((item) => (
            <PlainRow
              key={item.id}
              title={inboxLines(item).primary}
              detail={
                item.kind === "draft_request"
                  ? `${inboxLines(item).secondary} · New job`
                  : inboxLines(item).secondary
              }
              aside={
                <time
                  dateTime={item.createdAt.toISOString()}
                  className="lp-row-detail"
                >
                  {formatScannableWhen(item.createdAt, timeZone)}
                </time>
              }
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href={item.href}>{CLIENT_KINDS[item.kind]}</Link>
                </Button>
              }
            />
          ))}
        </PlainRows>
      )}
    </section>
  );
}
