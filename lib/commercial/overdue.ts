import { and, eq, inArray, lt } from "drizzle-orm";
import { withOrgQuery, type db } from "@/lib/db";
import { invoices } from "@/lib/db/schema";
import { dateKeyIn } from "@/lib/time/zone";

type Db = NonNullable<typeof db>;

/**
 * Sent or partially paid invoices with a balance whose due date is before
 * `today` ("YYYY-MM-DD"). An invoice is still on time on its due date. Drafts,
 * voids, paid and already overdue invoices never match, so a rerun is a no-op.
 */
export function overdueUpdate(database: Db, orgId: string, today: string) {
  return database
    .update(invoices)
    .set({ status: "overdue", updatedAt: new Date() })
    .where(
      and(
        eq(invoices.orgId, orgId),
        inArray(invoices.status, ["sent", "partially_paid"]),
        lt(invoices.dueDate, today),
        lt(invoices.amountPaidCents, invoices.totalCents)
      )
    )
    .returning({ id: invoices.id });
}

/** Mark an org's late invoices overdue. Returns how many changed. */
export async function markOverdueInvoices(
  orgId: string,
  timeZone: string,
  now: Date = new Date()
): Promise<number> {
  const rows = await withOrgQuery<{ id: string }[]>(orgId, (database) =>
    overdueUpdate(database, orgId, dateKeyIn(now, timeZone))
  );
  return rows.length;
}
