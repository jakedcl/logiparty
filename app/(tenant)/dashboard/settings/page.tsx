import Link from "next/link";
import { redirect } from "next/navigation";
import { BillingPanel } from "@/components/settings/billing-panel";
import { OrgSettingsEditor } from "@/components/settings/org-settings-editor";
import { PageHeader } from "@/components/ui/page-header";
import {
  canManageCommercial,
  canManageBilling,
  canManageJobs,
  canManageOrgSettings,
  canReviewAvailability,
  canSubmitAvailability,
} from "@/lib/auth/permissions";
import { getOrgForSession, requireSession } from "@/lib/org/context";
import { isStripeConfigured } from "@/lib/stripe";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ billing?: string }>;
}) {
  const session = await requireSession();
  const canSettings = canManageOrgSettings(session.user);
  const canBilling = canManageBilling(session.user);
  const canTimeOff =
    canSubmitAvailability(session.user) ||
    canReviewAvailability(session.user);
  const canActivity = canManageJobs(session.user);

  const org =
    canSettings || canBilling ? await getOrgForSession(session) : null;
  if ((canSettings || canBilling) && !org) redirect("/dashboard");

  const params = await searchParams;
  const billingFlash =
    params.billing === "success"
      ? "Checkout complete — status updates when Stripe confirms the subscription."
      : params.billing === "canceled"
        ? "Checkout canceled."
        : null;

  return (
    <div className="max-w-md space-y-8">
      <PageHeader
        title="Settings"
        description={
          canSettings
            ? "Your profile, organization, billing, time off, and activity."
            : canBilling && !canTimeOff && !canActivity
              ? "Your profile and subscription status."
              : "Your profile and account preferences."
        }
      />

      <nav className="lp-nav-list" aria-label="Settings sections">
        <Link href="/dashboard/settings/profile">
          <span className="font-semibold text-[var(--ink)]">My Profile</span>
          <span className="app-table-meta mt-0.5 block">Name and password</span>
        </Link>
        {canTimeOff ? (
          <Link href="/dashboard/settings/time-off">
            <span className="font-semibold text-[var(--ink)]">Time off</span>
            <span className="app-table-meta mt-0.5 block">
              {canReviewAvailability(session.user)
                ? "Request PTO and approve or deny pending requests"
                : "Request time off"}
            </span>
          </Link>
        ) : null}
        {canManageCommercial(session.user) ? (
          <Link href="/dashboard/settings/commercial">
            <span className="font-semibold text-[var(--ink)]">Pricing</span>
            <span className="app-table-meta mt-0.5 block">
              Rate cards for quotes
            </span>
          </Link>
        ) : null}
        {canActivity ? (
          <Link href="/dashboard/settings/activity">
            <span className="font-semibold text-[var(--ink)]">Activity log</span>
            <span className="app-table-meta mt-0.5 block">
              Recent org actions
            </span>
          </Link>
        ) : null}
      </nav>

      {billingFlash ? (
        <p className="border-t border-[var(--border)] py-3 text-sm text-[var(--ink-2)]">
          {billingFlash}
        </p>
      ) : null}

      {canSettings && org ? (
        <section id="branding" className="space-y-3">
          <h2 className="app-section-label">Organization</h2>
          <OrgSettingsEditor
            org={{
              name: org.name,
              logoUrl: org.logoUrl,
              primaryColor: org.primaryColor,
              timeZone: org.timeZone,
            }}
          />
        </section>
      ) : null}

      {canBilling && org ? (
        <BillingPanel
          configured={isStripeConfigured()}
          billingStatus={org.billingStatus}
          hasCustomer={Boolean(org.stripeCustomerId)}
        />
      ) : null}
    </div>
  );
}
