import Link from "next/link";
import { redirect } from "next/navigation";
import { StorageBillingPanel } from "@/components/invoices/storage-billing-panel";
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

  const candidates = await listStorageBillingCandidates(
    session.user.orgId,
    month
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
            Configure per-client storage rates and create draft monthly storage
            invoices for manager review. Invoices are never emailed or charged
            automatically.
          </p>
        </div>
      </div>

      <StorageBillingPanel
        orgId={session.user.orgId}
        billingMonth={month}
        candidates={candidates}
      />
    </div>
  );
}