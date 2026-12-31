import Link from "next/link";
import { redirect } from "next/navigation";
import { ReportsDashboard } from "@/components/reports/reports-dashboard";
import { PageHeader } from "@/components/ui/page-header";
import { canManageJobs } from "@/lib/auth/permissions";
import { resolveInvoiceExportRange } from "@/lib/commercial/invoice-export-range";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { getEffectiveNow } from "@/lib/time/effective-now";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const session = await requireSession();
  if (!canManageJobs(session.user)) redirect("/dashboard/my-jobs");

  const params = await searchParams;
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const { from, to } = resolveInvoiceExportRange(
    params,
    await getEffectiveNow(),
    timeZone,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Read-only snapshots for jobs, inventory pressure, crew, and fleet."
      />
      <ReportsDashboard
        orgId={session.user.orgId}
        from={from}
        to={to}
        timeZone={timeZone}
      />
      <p className="text-sm text-[var(--ink-2)]">
        <Link href="/dashboard" className="lp-link-quiet">
          ← Dashboard
        </Link>
      </p>
    </div>
  );
}
