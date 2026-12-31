"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function ReportsFilters({ from, to }: { from: string; to: string }) {
  const router = useRouter();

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
          defaultValue={from}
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
          defaultValue={to}
          className="rounded-md border border-[var(--line)] px-2 py-1.5 text-sm"
        />
      </label>
      <Button type="submit" size="sm">
        Apply
      </Button>
      <Button variant="outline" size="sm" asChild>
        <a href={`/api/reports/export?from=${from}&to=${to}`}>Export CSV</a>
      </Button>
    </form>
  );
}
