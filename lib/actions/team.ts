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
  orgAdminFlagChangeForbidden,
  wouldRemoveLastOrgAdmin,
} from "@/lib/team/membership-roles";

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

  await db
    .update(orgMemberships)
    .set({
      isOrgAdmin: nextIsOrgAdmin,
      isManager: nextIsManager,
      isStaff: nextIsStaff,
    })
    .where(
      and(
        eq(orgMemberships.id, membershipId),
        eq(orgMemberships.orgId, session.user.orgId)
      )
    );

  revalidatePath("/dashboard/team");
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