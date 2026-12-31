import { and, eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { activityLogInsertIf } from "@/lib/activity/log";
import type { db } from "@/lib/db";
import { availabilityRequests } from "@/lib/db/schema";

/**
 * Answers a time-off request once; run it with `withOrgQueries`. With two
 * managers at the same moment, the second waits on the first statement, then
 * writes nothing and the last statement returns no row.
 */
export function reviewTimeOffBatch(
  database: NonNullable<typeof db>,
  args: {
    orgId: string;
    actorId: string;
    requestId: string;
    requesterId: string;
    status: "Approved" | "Denied";
  }
): [BatchItem<"pg">, ...BatchItem<"pg">[]] {
  const { orgId, actorId, requestId, requesterId, status } = args;
  const stillPending = and(
    eq(availabilityRequests.id, requestId),
    eq(availabilityRequests.orgId, orgId),
    eq(availabilityRequests.status, "Pending")
  );
  return [
    database
      .select({ id: availabilityRequests.id })
      .from(availabilityRequests)
      .where(stillPending)
      .for("update"),
    activityLogInsertIf(
      database,
      {
        orgId,
        userId: actorId,
        action: `${status} availability request`,
        entityType: "availability_request",
        entityId: requestId,
        metadata: { status, forUserId: requesterId },
      },
      sql`EXISTS (SELECT 1 FROM ${availabilityRequests} WHERE ${stillPending})`
    ),
    database
      .update(availabilityRequests)
      .set({ status, reviewedBy: actorId })
      .where(stillPending)
      .returning({ id: availabilityRequests.id }),
  ];
}
