import { sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { db } from "@/lib/db";
import { activityLogs } from "@/lib/db/schema";

type Db = NonNullable<typeof db>;

export type ActivityEntry = {
  orgId: string;
  userId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  jobId?: string | null;
  isClientVisible?: boolean;
  createdAt?: Date;
};

/** Build an activity_logs insert for use inside withOrgQueries. */
export function activityLogInsert(
  database: Db,
  entry: ActivityEntry
): BatchItem<"pg"> {
  return database.insert(activityLogs).values({
    orgId: entry.orgId,
    userId: entry.userId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    metadata: entry.metadata ?? null,
    jobId: entry.jobId ?? null,
    isClientVisible: entry.isClientVisible ?? false,
    ...(entry.createdAt ? { createdAt: entry.createdAt } : {}),
  });
}

/**
 * Same row as activityLogInsert, but only written when `onlyIf` is true at that
 * point in the batch. Use it after a guarded UPDATE so the log entry is written
 * only when the update really happened.
 */
export function activityLogInsertIf(
  database: Db,
  entry: ActivityEntry,
  onlyIf: SQL
): BatchItem<"pg"> {
  const metadata = entry.metadata ? JSON.stringify(entry.metadata) : null;
  return database.execute(sql`
    INSERT INTO activity_logs
      (org_id, user_id, action, entity_type, entity_id, metadata, job_id, is_client_visible)
    SELECT
      ${entry.orgId}::uuid,
      ${entry.userId}::uuid,
      ${entry.action}::text,
      ${entry.entityType}::text,
      ${entry.entityId ?? null}::uuid,
      ${metadata}::jsonb,
      ${entry.jobId ?? null}::uuid,
      ${entry.isClientVisible ?? false}::boolean
    WHERE ${onlyIf}`);
}
