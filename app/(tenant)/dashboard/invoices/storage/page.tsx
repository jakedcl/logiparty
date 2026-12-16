import Link from "next/link";
import { redirect } from "next/navigation";
import { StorageBillingPanel } from "@/components/invoices/storage-billing-panel";
import { listUnbilledHandlingReceipts } from "@/lib/actions/handling-billing";
import { listStorageBillingCandidates } from "@/lib/actions/storage-billing";
import { canManageCommercial } from "@/lib/auth/permissions";
import { parseStorageBillingMonth } from "@/lib/commercial/storage-billing";
import { requireSession } from "@/lib/org/context";
import { dateKeyIn } from "@/lib/time/zone";

function defaultBillingMonth(): string {
  const now = new Date();
  const prior = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return dateKeyIn(prior).slice(0, 7);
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
    defaultBillingMonth();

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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-[var(--muted)] mb-1">
            <Link href="/dashboard/invoices" className="lp-link-quiet">
              Invoices
            </Link>
            <span className="mx-1">/</span>
            Storage billing
          </p>
          <h1 className="text-2xl font-semibold mb-1">Storage billing</h1>
          <p className="text-sm text-neutral-500 max-w-xl">
            Configure per-client storage and handling rates, create draft monthly
            storage invoices, and add receiving handling fees to draft invoices.
            Nothing is emailed or charged automatically.
          </p>
        </div>
      </div>

      <StorageBillingPanel
        orgId={orgId}
        billingMonth={month}
        candidates={candidates}
        unbilledHandlingByClient={unbilledHandlingEntries}
      />
    </div>
  );
}