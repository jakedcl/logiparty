import { createClientCompany } from "@/lib/actions/clients";
import type { listClientCompaniesWithContacts } from "@/lib/actions/clients";
import { createClientInvite } from "@/lib/actions/invites";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
function contactDisplayName(
  firstName: string | null,
  lastName: string | null,
  email: string
) {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  return name || email;
}

type Row = Awaited<ReturnType<typeof listClientCompaniesWithContacts>>[number];

export function ClientCompaniesList({ rows }: { rows: Row[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-neutral-500 py-4">
        No client companies yet. Use + Add company below.
      </p>
    );
  }

  return (
    <ul className="space-y-6">
      {rows.map(({ company, contacts }) => (
        <li key={company.id} className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
            <p className="text-sm font-medium text-neutral-900">{company.name}</p>
            <p className="text-xs text-neutral-500">
              {contacts.length} contact{contacts.length === 1 ? "" : "s"}
            </p>
          </div>

          {contacts.length === 0 ? (
            <p className="text-sm text-neutral-500 py-1 px-1">
              No contacts yet. Invite someone below.
            </p>
          ) : (
            <SurfaceCard>
              <DataTable
                columns={[
                  {
                    id: "name",
                    header: "Name",
                    headerClassName: "w-[10rem]",
                    render: (c) => contactDisplayName(c.firstName, c.lastName, c.email),
                  },
                  {
                    id: "email",
                    header: "Email",
                    render: (c) => c.email,
                  },
                  {
                    id: "title",
                    header: "Title",
                    headerClassName: "w-[8rem]",
                    render: (c) => c.title?.trim() || "—",
                  },
                ]}
                rows={contacts}
                getRowKey={(c) => c.clientUserId}
                mobileCard={(c) => ({
                  title: contactDisplayName(c.firstName, c.lastName, c.email),
                  subtitle: c.email,
                  footer: c.title?.trim() ? (
                    <span className="text-xs text-neutral-500">{c.title}</span>
                  ) : undefined,
                })}
              />
            </SurfaceCard>
          )}

          <details className="group px-1">
            <summary className="cursor-pointer list-none text-sm text-neutral-600 hover:text-neutral-900 select-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className="text-neutral-400 group-open:hidden"
                  aria-hidden
                >
                  +
                </span>
                <span
                  className="hidden text-neutral-400 group-open:inline"
                  aria-hidden
                >
                  −
                </span>
                Invite contact
              </span>
            </summary>
            <form
              action={createClientInvite}
              className="mt-2 grid gap-2 sm:grid-cols-3 sm:items-end max-w-2xl"
            >
              <input type="hidden" name="clientCompanyId" value={company.id} />
              <label className="text-xs text-neutral-500 sm:col-span-1">
                Email
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="contact@client.com"
                  className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-neutral-500 sm:col-span-1">
                Title
                <input
                  name="title"
                  placeholder="e.g. Event Producer"
                  className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
                />
              </label>
              <Button type="submit" size="sm" className="mt-4 h-[34px] sm:mt-0">
                Send invite
              </Button>
            </form>
          </details>
        </li>
      ))}
    </ul>
  );
}

export function AddClientCompanyForm() {
  return (
    <details className="group border-t border-neutral-200 pt-4">
      <summary className="cursor-pointer list-none text-sm text-neutral-600 hover:text-neutral-900 select-none [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="text-neutral-400 group-open:hidden" aria-hidden>
            +
          </span>
          <span
            className="hidden text-neutral-400 group-open:inline"
            aria-hidden
          >
            −
          </span>
          Add company
        </span>
      </summary>
      <form
        action={createClientCompany}
        className="mt-3 flex flex-wrap gap-2 items-end max-w-md"
      >
        <label className="flex-1 text-xs text-neutral-500 min-w-[12rem]">
          Company name
          <input
            name="name"
            required
            placeholder="Company name"
            className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
          />
        </label>
        <Button type="submit" size="sm" className="h-[34px]">
          Add
        </Button>
      </form>
    </details>
  );
}