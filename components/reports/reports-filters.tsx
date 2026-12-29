"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function ReportsFilters({ from, to }: { from: Date; to: Date }) {
  const router = useRouter();
  const fromValue = from.toISOString().slice(0, 10);
  const toValue = to.toISOString().slice(0, 10);

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const f = String(fd.get("from") ?? "");
        const t = String(fd.get("to") ?? "");
        router.push(`/dashboard/reports?from=${f}&to=${t}`);
      }}
    >
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-[var(--ink-3)]">
          From
        </span>
        <input
          type="date"
          name="from"
          defaultValue={fromValue}
          className="rounded-md border border-[var(--line)] px-2 py-1.5 text-sm"
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-[var(--ink-3)]">
          To
        </span>
        <input
          type="date"
          name="to"
          defaultValue={toValue}
          className="rounded-md border border-[var(--line)] px-2 py-1.5 text-sm"
        />
      </label>
      <Button type="submit" size="sm">
        Apply
      </Button>
      <Button variant="outline" size="sm" asChild>
        <a href={`/api/reports/export?from=${fromValue}&to=${toValue}`}>
          Export CSV
        </a>
      </Button>
    </form>
  );
}
