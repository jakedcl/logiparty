import { redirect } from "next/navigation";
import { canInviteUsers } from "@/lib/auth/permissions";
import { listClientCompaniesWithContacts } from "@/lib/actions/clients";
import { requireSession } from "@/lib/org/context";
import {
  AddClientCompanyForm,
  ClientCompaniesList,
} from "@/components/clients/client-companies-list";

export default async function ClientsPage() {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) redirect("/dashboard");

  const rows = await listClientCompaniesWithContacts(session.user.orgId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold mb-1">Client companies</h1>
        <p className="text-sm text-neutral-500">
          Your customers (e.g. Red Bull). Contacts appear under each company —
          invite more to the client portal.
        </p>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-medium text-neutral-800">
            Companies
            <span className="ml-1.5 text-neutral-400 font-normal">
              ({rows.length})
            </span>
          </h2>
        </div>

        <ClientCompaniesList rows={rows} />

        <AddClientCompanyForm />
      </section>
    </div>
  );
}