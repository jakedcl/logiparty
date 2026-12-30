"use server";

import { revalidatePath } from "next/cache";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { clientCompanies, clientUsers, users } from "@/lib/db/schema";
import { canInviteUsers } from "@/lib/auth/permissions";
import { displayEmailForUi } from "@/lib/demo/display-email";
import { requireSession } from "@/lib/org/context";
import { removeClientContactBatch } from "@/lib/team/offboarding";

export async function listClientCompaniesWithContacts(orgId: string) {
  const session = await requireSession();
  if (!canInviteUsers(session.user) || session.user.orgId !== orgId) {
    throw new Error("Forbidden");
  }
  if (!db) return [];

  const companies = await db
    .select()
    .from(clientCompanies)
    .where(eq(clientCompanies.orgId, orgId))
    .orderBy(asc(clientCompanies.name));

  const contactRows = await db
    .select({
      clientUserId: clientUsers.id,
      clientCompanyId: clientUsers.clientCompanyId,
      userId: clientUsers.userId,
      title: clientUsers.title,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(clientUsers)
    .innerJoin(users, eq(clientUsers.userId, users.id))
    .where(eq(clientUsers.orgId, orgId))
    .orderBy(asc(users.firstName), asc(users.email));

  const contactsByCompany = new Map<string, typeof contactRows>();
  for (const row of contactRows) {
    const list = contactsByCompany.get(row.clientCompanyId) ?? [];
    list.push(row);
    contactsByCompany.set(row.clientCompanyId, list);
  }

  return companies.map((company) => ({
    company,
    contacts: (contactsByCompany.get(company.id) ?? []).map((contact) => ({
      ...contact,
      email: displayEmailForUi(contact.email),
    })),
  }));
}

export async function createClientCompany(formData: FormData) {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const name = (formData.get("name") as string)?.trim();
  if (!name) throw new Error("Company name is required");

  await db.insert(clientCompanies).values({
    orgId: session.user.orgId,
    name,
  });

  revalidatePath("/dashboard/clients");
}

/** Takes a contact off a client company. See `lib/team/offboarding.ts`. */
export async function removeClientContact(formData: FormData) {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");
  const { orgId, id: actorId } = session.user;

  const clientUserId = formData.get("clientUserId") as string;
  if (!clientUserId) throw new Error("Missing contact");

  const [contact] = await db
    .select({
      clientCompanyId: clientUsers.clientCompanyId,
      companyName: clientCompanies.name,
      userId: clientUsers.userId,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(clientUsers)
    .innerJoin(users, eq(clientUsers.userId, users.id))
    .innerJoin(
      clientCompanies,
      eq(clientUsers.clientCompanyId, clientCompanies.id)
    )
    .where(and(eq(clientUsers.id, clientUserId), eq(clientUsers.orgId, orgId)))
    .limit(1);
  if (!contact) throw new Error("Forbidden");
  if (contact.userId === actorId) throw new Error("You cannot remove yourself");

  const results = await db.batch(
    removeClientContactBatch(db, {
      orgId,
      actorId,
      contact: {
        clientUserId,
        clientCompanyId: contact.clientCompanyId,
        companyName: contact.companyName,
        userId: contact.userId,
        email: contact.email,
        name:
          [contact.firstName, contact.lastName].filter(Boolean).join(" ") ||
          contact.email,
      },
    })
  );
  if ((results[1] as { rows: unknown[] }).rows.length === 0) {
    throw new Error("This contact was already removed. Reload the page.");
  }

  revalidatePath("/dashboard/clients");
  revalidatePath("/dashboard/team");
}
