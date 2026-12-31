import Link from "next/link";
import { redirect } from "next/navigation";
import { StorageBillingPanel } from "@/components/invoices/storage-billing-panel";
import { listUnbilledHandlingReceipts } from "@/lib/actions/handling-billing";
import { listStorageBillingCandidates } from "@/lib/actions/storage-billing";
import { canManageCommercial } from "@/lib/auth/permissions";
import { parseStorageBillingMonth } from "@/lib/commercial/storage-billing";
import { previousMonthKey } from "@/lib/northline-sandbox/fixture-date";
import { requireSession } from "@/lib/org/context";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { PageHeader } from "@/components/ui/page-header";

function defaultBillingMonth(now: Date): string {
  return previousMonthKey(now);
}

export default async function StorageBillingPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const session = await requireSession();
  if (!canManageCommercial(session.user)) redirect("/dashboard");

  const params = await searchParams;
  const month =
    (params.month && parseStorageBillingMonth(params.month)) ||
    defaultBillingMonth(await getEffectiveNow());

  const orgId = session.user.orgId;
  const candidates = await listStorageBillingCandidates(orgId, month);

  const handlingClients = candidates.filter((c) => c.hasHandlingRates);
  const unbilledHandlingEntries = await Promise.all(
    handlingClients.map(async (c) => ({
      clientCompanyId: c.clientCompanyId,
      clientName: c.clientName,
      receipts: await listUnbilledHandlingReceipts(orgId, c.clientCompanyId, 20),
    }))
  );

  return (
    <div className="space-y-8">
      <p className="app-table-meta">
        <Link href="/dashboard/invoices" className="lp-link-quiet">
          Invoices
        </Link>
        <span className="mx-1">/</span>
        Storage billing
      </p>
      <PageHeader
        title="Storage billing"
        description="Configure per-client storage and handling rates, create draft monthly storage invoices, and add receiving handling fees to draft invoices. Nothing is emailed or charged automatically."
      />

      <div data-demo-tour="storage-billing">
        <StorageBillingPanel
          orgId={orgId}
          billingMonth={month}
          candidates={candidates}
          unbilledHandlingByClient={unbilledHandlingEntries}
        />
      </div>
    </div>
  );
}
