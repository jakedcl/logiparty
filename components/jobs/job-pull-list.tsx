import Link from "next/link";
import { PrintButton } from "@/components/jobs/print-button";
import type { JobPullList } from "@/lib/actions/job-pull-list";
import type { PullListLine } from "@/lib/jobs/pull-list";
import { BUSINESS_TIME_ZONE } from "@/lib/time/zone";

function fmt(d: Date | null | undefined): string {
  if (!d) return "—";
  return d.toLocaleString(undefined, { timeZone: BUSINESS_TIME_ZONE });
}

type Props = {
  data: JobPullList;
  backHref: string;
  backLabel: string;
};

function PullListTable({ rows }: { rows: PullListLine[] }) {
  if (rows.length === 0) return null;

  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="border-b">
          <th className="py-1 pr-2 font-medium">Location</th>
          <th className="py-1 pr-2 font-medium">Item</th>
          <th className="py-1 pr-2 font-medium">Category</th>
          <th className="py-1 pr-2 font-medium text-right">Qty</th>
          <th className="py-1 pr-2 font-medium w-14 text-center">Pulled</th>
          <th className="py-1 font-medium">Notes</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((line) => (
          <tr key={line.id} className="border-b border-neutral-200">
            <td className="py-1.5 pr-2 align-top text-neutral-600 whitespace-nowrap">
              {line.warehouseLocation ?? "—"}
            </td>
            <td className="py-1.5 pr-2 align-top">
              {line.itemSku ? (
                <>
                  <span className="font-medium">{line.itemSku}</span>
                  <span className="text-neutral-600"> — {line.itemName}</span>
                </>
              ) : (
                line.itemName
              )}
            </td>
            <td className="py-1.5 pr-2 align-top text-neutral-600">
              {line.category ?? "—"}
            </td>
            <td className="py-1.5 pr-2 align-top text-right tabular-nums">
              {line.quantityAssigned}
            </td>
            <td className="py-1.5 pr-2 align-top">
              <span
                className="inline-block h-4 w-4 border border-neutral-800"
                aria-hidden
              />
            </td>
            <td className="py-1.5 align-top min-w-[8rem]">&nbsp;</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function JobPullListView({ data, backHref, backLabel }: Props) {
  const { job, sections } = data;
  const hasOrg = sections.org.length > 0;
  const hasClient = sections.client.length > 0;
  const hasBoth = hasOrg && hasClient;
  const hasAny = hasOrg || hasClient;

  return (
    <div className="space-y-6 max-w-3xl print:max-w-none">
      <div className="flex flex-wrap items-start justify-between gap-3 no-print">
        <div>
          <Link
            href={backHref}
            className="text-sm text-neutral-500 hover:text-neutral-800"
          >
            ← {backLabel}
          </Link>
          <h1 className="text-2xl font-semibold mt-2">Pull list</h1>
        </div>
        <PrintButton />
      </div>

      <article className="run-sheet space-y-5 text-sm">
        <header className="border-b pb-4">
          <h1 className="text-2xl font-semibold">{job.name}</h1>
          <p className="text-neutral-600 mt-1">{data.clientCompanyName}</p>
          {job.status === "cancelled" ? (
            <p className="mt-2 font-semibold uppercase">Cancelled. Do not pull.</p>
          ) : null}
          <dl className="mt-3 grid gap-1 sm:grid-cols-2">
            <div>
              <dt className="text-neutral-500">Load-out</dt>
              <dd>
                {fmt(job.loadOutStart)}
                {job.loadOutEnd ? ` → ${fmt(job.loadOutEnd)}` : null}
              </dd>
            </div>
            <div>
              <dt className="text-neutral-500">Venue</dt>
              <dd>{data.venueLabel ?? "—"}</dd>
            </div>
          </dl>
        </header>

        {!hasAny ? (
          <p className="text-neutral-500">No inventory assigned to this job.</p>
        ) : (
          <div className="space-y-6">
            {hasOrg ? (
              <section>
                {hasBoth ? (
                  <h2 className="font-semibold text-base mb-2">
                    Company inventory
                  </h2>
                ) : null}
                <PullListTable rows={sections.org} />
              </section>
            ) : null}
            {hasClient ? (
              <section>
                {hasBoth ? (
                  <h2 className="font-semibold text-base mb-2">
                    Client-owned inventory
                  </h2>
                ) : null}
                <PullListTable rows={sections.client} />
              </section>
            ) : null}
          </div>
        )}
      </article>
    </div>
  );
}