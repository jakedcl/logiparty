import type { NotificationItem } from "@/lib/actions/notifications";

const DETAIL_SEP = " · ";

/** Row title and second line: the thing itself first, then who and what kind. */
export function inboxLines(item: NotificationItem): {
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
