"use client";

import { useRouter } from "next/navigation";

export function InvoicesFilters({
  from,
  to,
}: {
  from: string;
  to: string;
}) {
  const router = useRouter();

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const f = String(fd.get("from") ?? "");
        const t = String(fd.get("to") ?? "");
        router.push(`/dashboard/invoices?from=${f}&to=${t}`);
      }}
    >
      <label className="text-sm">
        <span className="mb-1 block text-xs font-medium text-[var(--ink-3)]">
          From (issue date)
        </span>
        <input
          type="date"
          name="from"
          defaultValue={from}
          className="lp-input w-auto"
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
          className="lp-input w-auto"
        />
      </label>
      <button type="submit" className="lp-btn text-sm">
        Apply
      </button>
      <a
        href={`/api/invoices/export?from=${from}&to=${to}`}
        className="lp-btn-quiet text-sm"
      >
        Export CSV
      </a>
    </form>
  );
}
