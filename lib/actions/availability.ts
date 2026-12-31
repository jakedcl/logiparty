"use server";

import { randomUUID } from "crypto";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { activityLogInsert } from "@/lib/activity/log";
import { displayEmailForUi } from "@/lib/demo/display-email";
import {
  canReviewAvailability,
  canSubmitAvailability,
} from "@/lib/auth/permissions";
import { db, withOrgQueries, withOrgQuery } from "@/lib/db";
import {
  availabilityRequests,
  orgMemberships,
  users,
  type AvailabilityRequest,
  type AvailabilityStatus,
} from "@/lib/db/schema";
import { emailTimeOffDecision, emailTimeOffRequest } from "@/lib/email/events";
import { emailAfterResponse } from "@/lib/email/notify";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { reviewTimeOffBatch } from "@/lib/team/time-off-review";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { parseDateTimeLocal } from "@/lib/time/zone";

function parseDateTime(
  raw: FormDataEntryValue | null,
  label: string,
  timeZone: string
): Date {
  const value = String(raw ?? "").trim();
  if (!value) throw new Error(`${label} is required`);
  // datetime-local values are wall-clock times in the workspace zone, not server time.
  const d = parseDateTimeLocal(value, timeZone);
  if (!d) throw new Error(`Invalid ${label.toLowerCase()}`);
  return d;
}

function displayName(u: {
  firstName: string | null;
  lastName: string | null;
  email: string;
}): string {
  const name = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
  return name || displayEmailForUi(u.email);
}

export type AvailabilityRequestView = AvailabilityRequest & {
  userLabel: string;
};

async function enrichWithLabels(
  orgId: string,
  rows: AvailabilityRequest[]
): Promise<AvailabilityRequestView[]> {
  if (rows.length === 0) return [];
  const userIds = [...new Set(rows.map((r) => r.userId))];
  const people = await db!
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      email: users.email,
    })
    .from(users)
    .where(inArray(users.id, userIds));

  const byId = new Map(people.map((u) => [u.id, u]));

  return rows.map((row) => {
    const u = byId.get(row.userId);
    return {
      ...row,
      userLabel: u ? displayName(u) : "Unknown user",
    };
  });
}

export async function listMyAvailabilityRequests(
  orgId: string
): Promise<AvailabilityRequest[]> {
  const session = await requireSession();
  if (!canSubmitAvailability(session.user)) throw new Error("Forbidden");
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  return withOrgQuery<AvailabilityRequest[]>(orgId, (database) =>
    database
      .select()
      .from(availabilityRequests)
      .where(
        and(
          eq(availabilityRequests.orgId, orgId),
          eq(availabilityRequests.userId, session.user.id)
        )
      )
      .orderBy(desc(availabilityRequests.startTime))
  );
}

export async function listPendingAvailabilityRequests(
  orgId: string
): Promise<AvailabilityRequestView[]> {
  const session = await requireSession();
  if (!canReviewAvailability(session.user)) throw new Error("Forbidden");
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const rows = await withOrgQuery<AvailabilityRequest[]>(orgId, (database) =>
    database
      .select()
      .from(availabilityRequests)
      .where(
        and(
          eq(availabilityRequests.orgId, orgId),
          eq(availabilityRequests.status, "Pending")
        )
      )
      .orderBy(availabilityRequests.startTime)
  );
  if (rows.length === 0) return [];

  // Requests of someone taken off the team need no answer. They stay stored and
  // show again if the person comes back. Plain `db`: `logiparty_app` can't read
  // memberships.
  const team = await db!
    .select({ userId: orgMemberships.userId })
    .from(orgMemberships)
    .where(
      and(
        eq(orgMemberships.orgId, orgId),
        or(
          orgMemberships.isOrgAdmin,
          orgMemberships.isManager,
          orgMemberships.isStaff
        )
      )
    );
  const onTeam = new Set(team.map((m) => m.userId));
  return enrichWithLabels(
    orgId,
    rows.filter((row) => onTeam.has(row.userId))
  );
}

export async function listApprovedAvailabilityRequests(
  orgId: string
): Promise<AvailabilityRequestView[]> {
  const session = await requireSession();
  if (!canReviewAvailability(session.user)) throw new Error("Forbidden");
  if (session.user.orgId !== orgId) throw new Error("Forbidden");

  const rows = await withOrgQuery<AvailabilityRequest[]>(orgId, (database) =>
    database
      .select()
      .from(availabilityRequests)
      .where(
        and(
          eq(availabilityRequests.orgId, orgId),
          eq(availabilityRequests.status, "Approved")
        )
      )
      .orderBy(availabilityRequests.startTime)
  );

  return enrichWithLabels(orgId, rows);
}

export async function submitAvailabilityRequest(formData: FormData) {
  const session = await requireSession();
  if (!canSubmitAvailability(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const timeZone = await getOrgTimeZone(session.user.orgId);
  const startTime = parseDateTime(formData.get("startTime"), "Start time", timeZone);
  const endTime = parseDateTime(formData.get("endTime"), "End time", timeZone);
  if (endTime <= startTime) {
    throw new Error("End time must be after start time");
  }

  const reason = (formData.get("reason") as string)?.trim() || null;
  const id = randomUUID();
  const createdAt = await getEffectiveNow();

  await withOrgQueries(session.user.orgId, (database) => [
    database.insert(availabilityRequests).values({
      id,
      orgId: session.user.orgId,
      userId: session.user.id,
      startTime,
      endTime,
      reason,
      status: "Pending",
      createdAt,
    }),
    activityLogInsert(database, {
      orgId: session.user.orgId,
      userId: session.user.id,
      action: "Submitted availability request",
      entityType: "availability_request",
      entityId: id,
      metadata: { startTime: startTime.toISOString(), endTime: endTime.toISOString() },
      createdAt,
    }),
  ]);

  emailAfterResponse(() =>
    emailTimeOffRequest({
      actor: session.user,
      startTime,
      endTime,
      timeZone,
      reason,
    })
  );

  revalidatePath("/dashboard/settings/time-off");
  revalidatePath("/dashboard/settings");
}

function parseReviewStatus(
  raw: FormDataEntryValue | null
): Exclude<AvailabilityStatus, "Pending"> {
  const value = String(raw ?? "");
  if (value !== "Approved" && value !== "Denied") {
    throw new Error("Invalid review action");
  }
  return value;
}

export async function reviewAvailabilityRequest(formData: FormData) {
  const session = await requireSession();
  if (!canReviewAvailability(session.user)) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const id = formData.get("id") as string;
  if (!id) throw new Error("Missing request id");
  const status = parseReviewStatus(formData.get("status"));

  const rows = await withOrgQuery<AvailabilityRequest[]>(
    session.user.orgId,
    (database) =>
      database
        .select()
        .from(availabilityRequests)
        .where(
          and(
            eq(availabilityRequests.id, id),
            eq(availabilityRequests.orgId, session.user.orgId)
          )
        )
        .limit(1)
  );
  const existing = rows[0];
  if (!existing) throw new Error("Request not found");
  if (existing.status !== "Pending") {
    throw new Error("Request was already reviewed");
  }

  const timeZone = await getOrgTimeZone(session.user.orgId);
  const results = await withOrgQueries(session.user.orgId, (database) =>
    reviewTimeOffBatch(database, {
      orgId: session.user.orgId,
      actorId: session.user.id,
      requestId: id,
      requesterId: existing.userId,
      status,
    })
  );
  if ((results[2] as unknown[]).length === 0) {
    throw new Error("Request was already reviewed");
  }

  emailAfterResponse(() =>
    emailTimeOffDecision({
      actor: session.user,
      requesterId: existing.userId,
      approved: status === "Approved",
      startTime: existing.startTime,
      endTime: existing.endTime,
      timeZone,
    })
  );

  revalidatePath("/dashboard/settings/time-off");
  revalidatePath("/dashboard/settings");
}
