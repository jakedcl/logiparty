"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  orgMemberships,
  staffCapabilityTags,
  STAFF_TAGS,
  users,
} from "@/lib/db/schema";
import { canInviteUsers } from "@/lib/auth/permissions";
import { displayEmailForUi } from "@/lib/demo/display-email";
import { requireSession } from "@/lib/org/context";
import {
  memberRemovalBlockedReason,
  orgAdminFlagChangeForbidden,
  wouldRemoveLastOrgAdmin,
} from "@/lib/team/membership-roles";
import {
  OPEN_ASSIGNMENT,
  OPEN_JOB,
  removeStaffAccessBatch,
  updateRolesBatch,
} from "@/lib/team/offboarding";

export async function updateMembershipRoles(formData: FormData) {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const membershipId = formData.get("membershipId") as string;
  if (!membershipId) throw new Error("Missing membership");

  const [target] = await db
    .select()
    .from(orgMemberships)
    .where(
      and(
        eq(orgMemberships.id, membershipId),
        eq(orgMemberships.orgId, session.user.orgId)
      )
    )
    .limit(1);
  if (!target) throw new Error("Forbidden");

  const nextIsOrgAdmin = formData.get("isOrgAdmin") === "on";
  const nextIsManager = formData.get("isManager") === "on";
  const nextIsStaff = formData.get("isStaff") === "on";

  if (
    orgAdminFlagChangeForbidden({
      actorIsOrgAdmin: session.user.isOrgAdmin,
      currentIsOrgAdmin: target.isOrgAdmin,
      nextIsOrgAdmin,
    })
  ) {
    throw new Error("Forbidden");
  }

  if (
    wouldRemoveLastOrgAdmin({
      targetWasOrgAdmin: target.isOrgAdmin,
      nextIsOrgAdmin,
      orgAdminCount: await countOrgAdmins(session.user.orgId),
    })
  ) {
    throw new Error("Cannot remove the last organization admin");
  }

  if (!nextIsOrgAdmin && !nextIsManager && !nextIsStaff && !target.isClient) {
    throw new Error("Select at least one role");
  }

  const results = await db.batch(
    updateRolesBatch(db, {
      orgId: session.user.orgId,
      membershipId,
      current: target,
      next: {
        isOrgAdmin: nextIsOrgAdmin,
        isManager: nextIsManager,
        isStaff: nextIsStaff,
      },
    })
  );
  if ((results[1] as { rows: unknown[] }).rows.length === 0) {
    throw new Error("This member just changed. Reload the page and try again.");
  }

  revalidatePath("/dashboard/team");
}

/** Ends a person's staff access to this org. See `lib/team/offboarding.ts`. */
export async function removeTeamMember(formData: FormData) {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");
  const { orgId, id: actorId } = session.user;

  const membershipId = formData.get("membershipId") as string;
  if (!membershipId) throw new Error("Missing membership");

  const [target] = await db
    .select({
      userId: orgMemberships.userId,
      isOrgAdmin: orgMemberships.isOrgAdmin,
      isManager: orgMemberships.isManager,
      isStaff: orgMemberships.isStaff,
      isClient: orgMemberships.isClient,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(
      and(eq(orgMemberships.id, membershipId), eq(orgMemberships.orgId, orgId))
    )
    .limit(1);
  // Client-only contacts are removed on the Clients page.
  if (!target || !(target.isOrgAdmin || target.isManager || target.isStaff)) {
    throw new Error("Forbidden");
  }

  const blocked = memberRemovalBlockedReason({
    actorIsOrgAdmin: session.user.isOrgAdmin,
    isSelf: target.userId === actorId,
    targetIsOrgAdmin: target.isOrgAdmin,
    orgAdminCount: await countOrgAdmins(orgId),
  });
  if (blocked) throw new Error(blocked);

  const results = await db.batch(
    removeStaffAccessBatch(db, {
      orgId,
      actorId,
      target: {
        membershipId,
        userId: target.userId,
        email: target.email,
        name:
          [target.firstName, target.lastName].filter(Boolean).join(" ") ||
          target.email,
        isOrgAdmin: target.isOrgAdmin,
        isClient: target.isClient,
      },
    })
  );
  if ((results[1] as { rows: unknown[] }).rows.length === 0) {
    throw new Error("This member just changed. Reload the page and try again.");
  }

  // Crew and job lead names also show on jobs, dispatch and the client list.
  revalidatePath("/dashboard", "layout");
}

/**
 * Names of the open jobs each person would come off if removed, by user id.
 * Uses the same conditions as the removal itself.
 */
export async function listOpenJobsByMember(
  orgId: string
): Promise<Record<string, string[]>> {
  const session = await requireSession();
  if (!canInviteUsers(session.user) || session.user.orgId !== orgId) {
    throw new Error("Forbidden");
  }
  if (!db) return {};
  const { rows } = await db.execute<{ user_id: string; name: string }>(sql`
    SELECT user_id, name FROM (
      SELECT a.user_id, j.id, j.name FROM job_assignments a
      JOIN jobs j ON j.id = a.job_id
      WHERE a.org_id = ${orgId} AND j.org_id = ${orgId}
        AND ${OPEN_JOB} AND ${OPEN_ASSIGNMENT}
      UNION
      SELECT j.job_lead_user_id, j.id, j.name FROM jobs j
      WHERE j.org_id = ${orgId} AND j.job_lead_user_id IS NOT NULL
        AND ${OPEN_JOB}
    ) open_jobs
    ORDER BY name`);
  const byUser: Record<string, string[]> = {};
  for (const row of rows) (byUser[row.user_id] ??= []).push(row.name);
  return byUser;
}

async function countOrgAdmins(orgId: string): Promise<number> {
  if (!db) return 0;
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(orgMemberships)
    .where(and(eq(orgMemberships.orgId, orgId), eq(orgMemberships.isOrgAdmin, true)));
  return row?.count ?? 0;
}

export async function updateStaffTags(formData: FormData) {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const membershipId = formData.get("membershipId") as string;
  if (!membershipId) throw new Error("Missing membership");

  const [membership] = await db
    .select({ id: orgMemberships.id })
    .from(orgMemberships)
    .where(
      and(
        eq(orgMemberships.id, membershipId),
        eq(orgMemberships.orgId, session.user.orgId)
      )
    )
    .limit(1);
  if (!membership) throw new Error("Forbidden");

  const selected = STAFF_TAGS.filter(
    (tag) => formData.get(`tag-${tag}`) === "on"
  );

  const deleteTags = db
    .delete(staffCapabilityTags)
    .where(eq(staffCapabilityTags.membershipId, membership.id));

  if (selected.length > 0) {
    await db.batch([
      deleteTags,
      db.insert(staffCapabilityTags).values(
        selected.map((tag) => ({ membershipId: membership.id, tag }))
      ),
    ]);
  } else {
    await deleteTags;
  }

  revalidatePath("/dashboard/team");
}

export async function listTeamMembers(orgId: string) {
  const session = await requireSession();
  if (!canInviteUsers(session.user) || session.user.orgId !== orgId) {
    throw new Error("Forbidden");
  }
  if (!db) return [];
  const rows = await db
    .select({
      membership: orgMemberships,
      user: {
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        email: users.email,
      },
    })
    .from(orgMemberships)
    .innerJoin(users, eq(orgMemberships.userId, users.id))
    .where(eq(orgMemberships.orgId, orgId));

  const tags = await db
    .select({
      membershipId: staffCapabilityTags.membershipId,
      tag: staffCapabilityTags.tag,
    })
    .from(staffCapabilityTags)
    .innerJoin(
      orgMemberships,
      eq(staffCapabilityTags.membershipId, orgMemberships.id)
    )
    .where(eq(orgMemberships.orgId, session.user.orgId));
  const tagsByMembership = new Map<string, string[]>();
  for (const t of tags) {
    const list = tagsByMembership.get(t.membershipId) ?? [];
    list.push(t.tag);
    tagsByMembership.set(t.membershipId, list);
  }

  return rows.map((r) => ({
    ...r,
    user: {
      ...r.user,
      email: displayEmailForUi(r.user.email),
    },
    tags: tagsByMembership.get(r.membership.id) ?? [],
  }));
}

/** @internal For tests and authorization checks. */
export { countOrgAdmins };