import { createClientCompany } from "@/lib/actions/clients";
import type { listClientCompaniesWithContacts } from "@/lib/actions/clients";
import { createClientInvite } from "@/lib/actions/invites";
import { ContactMenu } from "@/components/clients/contact-menu";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function contactDisplayName(
  firstName: string | null,
  lastName: string | null,
  email: string
) {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  return name || email;
}

type Row = Awaited<ReturnType<typeof listClientCompaniesWithContacts>>[number];
type Contact = Row["contacts"][number];

export function ClientCompaniesList({
  rows,
  currentUserId,
}: {
  rows: Row[];
  currentUserId: string;
}) {
  const contactMenu = (c: Contact, companyName: string) =>
    c.userId === currentUserId ? null : (
      <ContactMenu
        clientUserId={c.clientUserId}
        name={contactDisplayName(c.firstName, c.lastName, c.email)}
        companyName={companyName}
      />
    );

  if (rows.length === 0) {
    return (
      <p className="app-empty">
        No client companies yet. Use + Add company below.
      </p>
    );
  }

  return (
    <ul className="space-y-6">
      {rows.map(({ company, contacts }) => (
        <li key={company.id} className="space-y-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1">
            <p className="text-[13.5px] font-medium leading-[1.25] text-[var(--ink)]">
              {company.name}
            </p>
            <p className="app-table-meta">
              {contacts.length} contact{contacts.length === 1 ? "" : "s"}
            </p>
          </div>

          {contacts.length === 0 ? (
            <p className="app-table-meta py-1 px-1">
              No contacts yet. Invite someone below.
            </p>
          ) : (
            <SurfaceCard>
              <DataTable
                columns={[
                  {
                    id: "name",
                    header: "Name",
                    headerClassName: "w-[12rem]",
                    render: (c: Contact) => (
                      <TwoLineCell
                        primary={contactDisplayName(
                          c.firstName,
                          c.lastName,
                          c.email
                        )}
                        secondary={c.title?.trim() || undefined}
                      />
                    ),
                  },
                  {
                    id: "email",
                    header: "Email",
                    cellClassName: "app-table-meta",
                    render: (c: Contact) => c.email,
                  },
                  {
                    id: "title",
                    header: "Title",
                    headerClassName: "w-[8rem]",
                    cellClassName: "app-table-meta",
                    render: (c: Contact) => c.title?.trim() || "—",
                  },
                  {
                    id: "actions",
                    header: "",
                    headerClassName: "w-[3.5rem]",
                    align: "right" as const,
                    render: (c: Contact) => contactMenu(c, company.name),
                  },
                ]}
                rows={contacts}
                getRowKey={(c) => c.clientUserId}
                mobileCard={(c) => ({
                  topEnd: contactMenu(c, company.name),
                  title: contactDisplayName(c.firstName, c.lastName, c.email),
                  subtitle: c.email,
                  footer: c.title?.trim() ? (
                    <span className="app-table-meta">{c.title}</span>
                  ) : undefined,
                })}
              />
            </SurfaceCard>
          )}

          <details className="group px-1">
            <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className="text-[var(--ink-3)] group-open:hidden"
                  aria-hidden
                >
                  +
                </span>
                <span
                  className="hidden text-[var(--ink-3)] group-open:inline"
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
              <label className="app-label sm:col-span-1">
                Email
                <input
                  name="email"
                  type="email"
                  required
                  placeholder="contact@client.com"
                  className="lp-input mt-1"
                />
              </label>
              <label className="app-label sm:col-span-1">
                Title
                <input
                  name="title"
                  placeholder="e.g. Event Producer"
                  className="lp-input mt-1"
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
    <details className="group border-t border-[var(--line)] pt-4">
      <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="text-[var(--ink-3)] group-open:hidden" aria-hidden>
            +
          </span>
          <span
            className="hidden text-[var(--ink-3)] group-open:inline"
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
        <label className="app-label flex-1 min-w-[12rem]">
          Company name
          <input
            name="name"
            required
            placeholder="Company name"
            className="lp-input mt-1"
          />
        </label>
        <Button type="submit" size="sm" className="h-[34px]">
          Add
        </Button>
      </form>
    </details>
  );
}
