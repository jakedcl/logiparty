import { cn } from "@/lib/utils";
import type { NotificationItem } from "@/lib/actions/notifications";

const KIND_STYLES: Record<
  NotificationItem["kind"],
  { label: string; className: string }
> = {
  draft_request: {
    label: "Job request",
    className: "lp-attn-job-request",
  },
  client_note: {
    label: "Note",
    className: "lp-attn-note",
  },
  inventory_request: {
    label: "Inventory",
    className: "lp-attn-inventory",
  },
  assignment: {
    label: "Assignment",
    className: "lp-attn-assignment",
  },
  quote_pending: {
    label: "Quote",
    className: "lp-attn-quote",
  },
  quote_response: {
    label: "Quote",
    className: "lp-attn-quote",
  },
};

export function attentionKindLabel(kind: NotificationItem["kind"]): string {
  return KIND_STYLES[kind].label;
}

export function AttentionKindBadge({
  kind,
  className,
}: {
  kind: NotificationItem["kind"];
  className?: string;
}) {
  const { label, className: tone } = KIND_STYLES[kind];
  return (
    <span className={cn("lp-status", tone, className)}>{label}</span>
  );
}