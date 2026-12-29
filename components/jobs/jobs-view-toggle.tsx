import { SegmentedControl } from "@/components/marketing/segmented-control";

type View = "list" | "calendar";

type Props = {
  basePath: string;
  view: View;
  /** Preserve month when switching back to calendar */
  month?: string;
  /** Preserve client filter when switching list ↔ calendar */
  client?: string;
};

function hrefWithQuery(
  basePath: string,
  params: Record<string, string | undefined>
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  const qs = query.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function JobsViewToggle({ basePath, view, month, client }: Props) {
  const calendarMonth =
    month && /^\d{4}-\d{2}$/.test(month) ? month : undefined;

  return (
    <SegmentedControl
      ariaLabel="View"
      value={view}
      segments={[
        {
          id: "list",
          label: "List",
          href: hrefWithQuery(basePath, { client }),
        },
        {
          id: "calendar",
          label: "Calendar",
          href: hrefWithQuery(basePath, {
            view: "calendar",
            month: calendarMonth,
            client,
          }),
        },
      ]}
    />
  );
}
