import { redirect } from "next/navigation";
import { canInviteUsers } from "@/lib/auth/permissions";
import { listClientCompaniesWithContacts } from "@/lib/actions/clients";
import { requireSession } from "@/lib/org/context";
import {
  AddClientCompanyForm,
  ClientCompaniesList,
} from "@/components/clients/client-companies-list";
import { PageHeader } from "@/components/ui/page-header";

export default async function ClientsPage() {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) redirect("/dashboard");

  const rows = await listClientCompaniesWithContacts(session.user.orgId);

  return (
    <div className="space-y-8">
      <PageHeader
        title="Client companies"
        description="Your customers (e.g. Red Bull). Contacts appear under each company — invite more to the client portal."
      />

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="app-section-label">
            Companies
            <span className="lp-section-meta">({rows.length})</span>
          </h2>
        </div>

        <ClientCompaniesList rows={rows} currentUserId={session.user.id} />

        <AddClientCompanyForm />
      </section>
    </div>
  );
}
