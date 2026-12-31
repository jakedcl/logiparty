import { sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { activityLogInsertIf } from "@/lib/activity/log";
import type { db } from "@/lib/db";

/**
 * SQL for taking a person out of an org. Each function returns the statements of
 * one batch (one transaction). They run on the plain `db` client because
 * `logiparty_app` has no rights on `org_memberships`, so every statement names
 * the org itself.
 *
 * Only access is removed. The `users` row stays: it may belong to other orgs,
 * and past jobs, activity, documents and invoices still point at it.
 */

type Db = NonNullable<typeof db>;
type Batch = [BatchItem<"pg">, ...BatchItem<"pg">[]];

/** Jobs that still need people: not completed or denied, and not over yet. */
export const OPEN_JOB: SQL = sql`(
  j.status IN ('draft', 'upcoming', 'ready')
  AND (j.load_out_end IS NULL OR j.load_out_end >= now())
)`;

/** Work not done yet: no hours logged, and not a load-in that is already over. */
export const OPEN_ASSIGNMENT: SQL = sql`(
  a.actual_hours IS NULL
  AND (a.phase <> 'LoadIn' OR j.load_in_end IS NULL OR j.load_in_end >= now())
)`;

/** Stops two admins from removing or demoting each other at the same moment. */
function membershipLock(database: Db, orgId: string) {
  return database.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${"logiparty:org-members:" + orgId}, 0))`
  );
}

/**
 * Changes someone's staff roles. If the membership changed since it was read, or
 * this would leave the org without an admin, nothing is written and the second
 * statement returns no row.
 */
export function updateRolesBatch(
  database: Db,
  args: {
    orgId: string;
    membershipId: string;
    /** As read before the checks. */
    current: { isOrgAdmin: boolean; isClient: boolean };
    next: { isOrgAdmin: boolean; isManager: boolean; isStaff: boolean };
  }
): Batch {
  const { orgId, membershipId, current, next } = args;
  return [
    membershipLock(database, orgId),
    database.execute(sql`
      UPDATE org_memberships m
      SET is_org_admin = ${next.isOrgAdmin}, is_manager = ${next.isManager},
        is_staff = ${next.isStaff}
      WHERE m.id = ${membershipId} AND m.org_id = ${orgId}
        AND m.is_org_admin = ${current.isOrgAdmin}
        AND m.is_client = ${current.isClient}
        AND (${next.isOrgAdmin}::boolean OR NOT m.is_org_admin OR EXISTS (
          SELECT 1 FROM org_memberships o
          WHERE o.org_id = ${orgId} AND o.is_org_admin AND o.id <> m.id
        ))
      RETURNING m.id`),
  ];
}

/**
 * Ends staff access: roles, tags, open crew assignments, open job lead slots and
 * pending staff invites. Someone who is also a client contact keeps the portal.
 * If the membership changed since it was read, or it is the last admin, nothing
 * is written and the second statement returns no row.
 */
export function removeStaffAccessBatch(
  database: Db,
  args: {
    orgId: string;
    actorId: string;
    target: {
      membershipId: string;
      userId: string;
      email: string;
      name: string;
      isOrgAdmin: boolean;
      isClient: boolean;
    };
  }
): Batch {
  const { orgId, actorId, target } = args;
  const unchanged = sql`
    m.id = ${target.membershipId} AND m.org_id = ${orgId}
    AND m.user_id = ${target.userId} AND m.user_id <> ${actorId}
    AND m.is_org_admin = ${target.isOrgAdmin} AND m.is_client = ${target.isClient}
    AND (NOT m.is_org_admin OR EXISTS (
      SELECT 1 FROM org_memberships o
      WHERE o.org_id = ${orgId} AND o.is_org_admin AND o.id <> m.id
    ))`;
  const removed = sql`NOT EXISTS (
    SELECT 1 FROM org_memberships m
    WHERE m.org_id = ${orgId} AND m.user_id = ${target.userId}
      AND (m.is_org_admin OR m.is_manager OR m.is_staff)
  )`;

  return [
    membershipLock(database, orgId),
    target.isClient
      ? database.execute(sql`
          UPDATE org_memberships m
          SET is_org_admin = false, is_manager = false, is_staff = false
          WHERE ${unchanged} RETURNING m.id`)
      : database.execute(sql`
          DELETE FROM org_memberships m WHERE ${unchanged} RETURNING m.id`),
    database.execute(sql`
      DELETE FROM staff_capability_tags
      WHERE membership_id = ${target.membershipId} AND ${removed}`),
    database.execute(sql`
      DELETE FROM job_assignments a USING jobs j
      WHERE j.id = a.job_id AND a.org_id = ${orgId} AND j.org_id = ${orgId}
        AND a.user_id = ${target.userId}
        AND ${OPEN_JOB} AND ${OPEN_ASSIGNMENT} AND ${removed}`),
    database.execute(sql`
      UPDATE jobs j SET job_lead_user_id = NULL, updated_at = now()
      WHERE j.org_id = ${orgId} AND j.job_lead_user_id = ${target.userId}
        AND ${OPEN_JOB} AND ${removed}`),
    database.execute(sql`
      UPDATE invites SET expires_at = now()
      WHERE org_id = ${orgId} AND lower(email) = lower(${target.email})
        AND accepted_at IS NULL AND expires_at > now()
        AND (${!target.isClient}::boolean OR NOT is_client) AND ${removed}`),
    activityLogInsertIf(
      database,
      {
        orgId,
        userId: actorId,
        action: `Removed "${target.name}" from the team`,
        entityType: "org_membership",
        entityId: target.membershipId,
        metadata: { userId: target.userId, keptClientAccess: target.isClient },
      },
      removed
    ),
  ];
}

/**
 * Takes a contact off one client company. The portal closes when that was their
 * last company here; staff roles are never touched. The second statement returns
 * no row when there was nothing to remove.
 */
export function removeClientContactBatch(
  database: Db,
  args: {
    orgId: string;
    actorId: string;
    contact: {
      clientUserId: string;
      clientCompanyId: string;
      companyName: string;
      userId: string;
      email: string;
      name: string;
    };
  }
): Batch {
  const { orgId, actorId, contact } = args;
  const noCompanyLeft = sql`NOT EXISTS (
    SELECT 1 FROM client_users c
    WHERE c.org_id = ${orgId} AND c.user_id = ${contact.userId}
  )`;
  const noMembershipLeft = sql`NOT EXISTS (
    SELECT 1 FROM org_memberships m
    WHERE m.org_id = ${orgId} AND m.user_id = ${contact.userId}
  )`;

  return [
    membershipLock(database, orgId),
    database.execute(sql`
      DELETE FROM client_users
      WHERE id = ${contact.clientUserId} AND org_id = ${orgId}
        AND user_id = ${contact.userId} AND user_id <> ${actorId}
      RETURNING id`),
    database.execute(sql`
      DELETE FROM org_memberships
      WHERE org_id = ${orgId} AND user_id = ${contact.userId}
        AND NOT is_org_admin AND NOT is_manager AND NOT is_staff
        AND ${noCompanyLeft}`),
    database.execute(sql`
      UPDATE org_memberships SET is_client = false
      WHERE org_id = ${orgId} AND user_id = ${contact.userId} AND is_client
        AND ${noCompanyLeft}`),
    database.execute(sql`
      UPDATE invites SET expires_at = now()
      WHERE org_id = ${orgId} AND lower(email) = lower(${contact.email})
        AND accepted_at IS NULL AND expires_at > now()
        AND (
          client_company_id = ${contact.clientCompanyId}
          OR (is_client AND ${noCompanyLeft})
          OR ${noMembershipLeft}
        )`),
    activityLogInsertIf(
      database,
      {
        orgId,
        userId: actorId,
        action: `Removed client contact "${contact.name}" from ${contact.companyName}`,
        entityType: "client_user",
        entityId: contact.clientUserId,
        metadata: {
          userId: contact.userId,
          clientCompanyId: contact.clientCompanyId,
        },
      },
      sql`NOT EXISTS (SELECT 1 FROM client_users WHERE id = ${contact.clientUserId})`
    ),
  ];
}
