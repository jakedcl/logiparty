"use server";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  canManageClientInventory,
  canManageJobs,
  canViewMyJobs,
} from "@/lib/auth/permissions";
import { db, withOrgQuery } from "@/lib/db";
import {
  clientCompanies,
  clientInventoryRequests,
  clientNotes,
  jobAssignments,
  jobs,
  quotes,
} from "@/lib/db/schema";
import { assignmentPhaseLabel } from "@/lib/format/assignment";
import { LOCKING_JOB_STATUSES } from "@/lib/jobs/status";
import { getSessionStaffTags, requireSession } from "@/lib/org/context";
import { getEffectiveNow } from "@/lib/time/effective-now";

export type NotificationItem = {
  id: string;
  kind:
    | "draft_request"
    | "inventory_request"
    | "client_note"
    | "assignment"
    | "quote_pending"
    | "quote_response";
  title: string;
  detail: string;
  href: string;
  createdAt: Date;
  /** Set for inventory_request so the inbox can Approve/Deny inline */
  inventoryRequestId?: string;
  /** Set for client_note so the inbox can Mark read inline */
  clientNoteId?: string;
  /** Full body preview for client notes */
  bodyPreview?: string;
};

const LIMIT = 40;

function inventoryTypeLabel(type: string): string {
  switch (type) {
    case "add":
      return "Add item";
    case "qty_change":
      return "Qty change";
    case "remove":
      return "Remove";
    default:
      return "Inventory";
  }
}

export async function listNotifications(
  orgId: string
): Promise<NotificationItem[]> {
  const session = await requireSession();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const tags = await getSessionStaffTags(session);
  const isManager = canManageJobs(session.user);
  const canInventory = canManageClientInventory(session.user, tags);
  const isStaff = canViewMyJobs(session.user);
  if (!isManager && !isStaff && !canInventory) throw new Error("Forbidden");

  const items: NotificationItem[] = [];
  const fallbackNow = await getEffectiveNow();

  if (isManager) {
    const drafts = await withOrgQuery<
      {
        id: string;
        name: string;
        createdAt: Date;
        clientName: string | null;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: jobs.id,
          name: jobs.name,
          createdAt: jobs.createdAt,
          clientName: clientCompanies.name,
        })
        .from(jobs)
        .leftJoin(
          clientCompanies,
          eq(jobs.clientCompanyId, clientCompanies.id)
        )
        .where(and(eq(jobs.orgId, orgId), eq(jobs.status, "draft")))
        .orderBy(desc(jobs.createdAt))
        .limit(LIMIT)
    );

    for (const row of drafts) {
      items.push({
        id: `draft:${row.id}`,
        kind: "draft_request",
        title: "Client job request",
        detail: `${row.name} · ${row.clientName ?? "Client"}`,
        href: `/dashboard/jobs/${row.id}`,
        createdAt: row.createdAt,
      });
    }

    const notes = await withOrgQuery<
      {
        id: string;
        subject: string | null;
        body: string;
        createdAt: Date;
        clientName: string | null;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: clientNotes.id,
          subject: clientNotes.subject,
          body: clientNotes.body,
          createdAt: clientNotes.createdAt,
          clientName: clientCompanies.name,
        })
        .from(clientNotes)
        .leftJoin(
          clientCompanies,
          eq(clientNotes.clientCompanyId, clientCompanies.id)
        )
        .where(and(eq(clientNotes.orgId, orgId), isNull(clientNotes.readAt)))
        .orderBy(desc(clientNotes.createdAt))
        .limit(LIMIT)
    );

    for (const row of notes) {
      const preview = row.body.replace(/\s+/g, " ").trim();
      const short =
        preview.length > 100 ? `${preview.slice(0, 99)}…` : preview;
      items.push({
        id: `note:${row.id}`,
        kind: "client_note",
        title: row.subject?.trim() || "Client note",
        detail: `${row.clientName ?? "Client"} · ${short}`,
        href: `/dashboard/notifications`,
        createdAt: row.createdAt,
        clientNoteId: row.id,
        bodyPreview: preview,
      });
    }

    const pendingQuotes = await withOrgQuery<
      {
        id: string;
        title: string;
        quoteNumber: string;
        sentAt: Date | null;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: quotes.id,
          title: quotes.title,
          quoteNumber: quotes.quoteNumber,
          sentAt: quotes.sentAt,
        })
        .from(quotes)
        .where(and(eq(quotes.orgId, orgId), eq(quotes.status, "sent")))
        .orderBy(desc(quotes.sentAt))
        .limit(LIMIT)
    );

    for (const row of pendingQuotes) {
      items.push({
        id: `quote-pending:${row.id}`,
        kind: "quote_pending",
        title: "Quote awaiting client",
        detail: `${row.quoteNumber} · ${row.title}`,
        href: `/dashboard/quotes/${row.id}`,
        createdAt: row.sentAt ?? fallbackNow,
      });
    }

    const recentQuoteResponses = await withOrgQuery<
      {
        id: string;
        title: string;
        quoteNumber: string;
        status: string;
        updatedAt: Date;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: quotes.id,
          title: quotes.title,
          quoteNumber: quotes.quoteNumber,
          status: quotes.status,
          updatedAt: quotes.updatedAt,
        })
        .from(quotes)
        .where(
          and(
            eq(quotes.orgId, orgId),
            inArray(quotes.status, ["approved", "declined"])
          )
        )
        .orderBy(desc(quotes.updatedAt))
        .limit(10)
    );

    for (const row of recentQuoteResponses) {
      const since = fallbackNow.getTime() - row.updatedAt.getTime();
      if (since > 7 * 24 * 60 * 60 * 1000) continue;
      items.push({
        id: `quote-res:${row.id}:${row.status}`,
        kind: "quote_response",
        title:
          row.status === "approved" ? "Quote approved" : "Quote declined",
        detail: `${row.quoteNumber} · ${row.title}`,
        href: `/dashboard/quotes/${row.id}`,
        createdAt: row.updatedAt,
      });
    }
  }

  if (canInventory) {
    const invReqs = await withOrgQuery<
      {
        id: string;
        type: string;
        createdAt: Date;
        proposedName: string | null;
        proposedSku: string | null;
        clientName: string | null;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: clientInventoryRequests.id,
          type: clientInventoryRequests.type,
          createdAt: clientInventoryRequests.createdAt,
          proposedName: clientInventoryRequests.proposedName,
          proposedSku: clientInventoryRequests.proposedSku,
          clientName: clientCompanies.name,
        })
        .from(clientInventoryRequests)
        .leftJoin(
          clientCompanies,
          eq(clientInventoryRequests.clientCompanyId, clientCompanies.id)
        )
        .where(
          and(
            eq(clientInventoryRequests.orgId, orgId),
            eq(clientInventoryRequests.status, "pending")
          )
        )
        .orderBy(desc(clientInventoryRequests.createdAt))
        .limit(LIMIT)
    );

    for (const row of invReqs) {
      const label =
        row.proposedName ?? row.proposedSku ?? inventoryTypeLabel(row.type);
      items.push({
        id: `inv:${row.id}`,
        kind: "inventory_request",
        title: `Inventory · ${inventoryTypeLabel(row.type)}`,
        detail: `${label} · ${row.clientName ?? "Client"}`,
        href: `/dashboard/inventory?tab=client`,
        createdAt: row.createdAt,
        inventoryRequestId: row.id,
      });
    }
  }

  if (isStaff) {
    const assignments = await withOrgQuery<
      {
        id: string;
        jobId: string;
        phase: string;
        assignedRole: string;
        createdAt: Date;
        jobName: string;
        jobStatus: string;
        clientName: string | null;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: jobAssignments.id,
          jobId: jobAssignments.jobId,
          phase: jobAssignments.phase,
          assignedRole: jobAssignments.assignedRole,
          createdAt: jobAssignments.createdAt,
          jobName: jobs.name,
          jobStatus: jobs.status,
          clientName: clientCompanies.name,
        })
        .from(jobAssignments)
        .innerJoin(jobs, eq(jobAssignments.jobId, jobs.id))
        .leftJoin(
          clientCompanies,
          eq(jobs.clientCompanyId, clientCompanies.id)
        )
        .where(
          and(
            eq(jobAssignments.orgId, orgId),
            eq(jobAssignments.userId, session.user.id),
            inArray(jobs.status, LOCKING_JOB_STATUSES)
          )
        )
        .orderBy(desc(jobAssignments.createdAt))
        .limit(LIMIT)
    );

    for (const row of assignments) {
      items.push({
        id: `assign:${row.id}`,
        kind: "assignment",
        title: `Assigned · ${assignmentPhaseLabel(row.phase)} ${row.assignedRole}`,
        detail: `${row.jobName} · ${row.clientName ?? "Client"} · ${row.jobStatus}`,
        href: `/dashboard/my-jobs/${row.jobId}`,
        createdAt: row.createdAt,
      });
    }

    const pendingQuotes = await withOrgQuery<
      { id: string; title: string; quoteNumber: string; createdAt: Date }[]
    >(orgId, (database) =>
      database
        .select({
          id: quotes.id,
          title: quotes.title,
          quoteNumber: quotes.quoteNumber,
          createdAt: quotes.sentAt,
        })
        .from(quotes)
        .where(and(eq(quotes.orgId, orgId), eq(quotes.status, "sent")))
        .orderBy(desc(quotes.sentAt))
        .limit(LIMIT)
    );

    for (const row of pendingQuotes) {
      items.push({
        id: `quote-pending:${row.id}`,
        kind: "quote_pending",
        title: "Quote awaiting client",
        detail: `${row.quoteNumber} · ${row.title}`,
        href: `/dashboard/quotes/${row.id}`,
        createdAt: row.createdAt ?? fallbackNow,
      });
    }

    const recentQuoteResponses = await withOrgQuery<
      {
        id: string;
        title: string;
        quoteNumber: string;
        status: string;
        updatedAt: Date;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: quotes.id,
          title: quotes.title,
          quoteNumber: quotes.quoteNumber,
          status: quotes.status,
          updatedAt: quotes.updatedAt,
        })
        .from(quotes)
        .where(
          and(
            eq(quotes.orgId, orgId),
            inArray(quotes.status, ["approved", "declined"])
          )
        )
        .orderBy(desc(quotes.updatedAt))
        .limit(10)
    );

    for (const row of recentQuoteResponses) {
      const since = fallbackNow.getTime() - row.updatedAt.getTime();
      if (since > 7 * 24 * 60 * 60 * 1000) continue;
      items.push({
        id: `quote-res:${row.id}:${row.status}`,
        kind: "quote_response",
        title:
          row.status === "approved" ? "Quote approved" : "Quote declined",
        detail: `${row.quoteNumber} · ${row.title}`,
        href: `/dashboard/quotes/${row.id}`,
        createdAt: row.updatedAt,
      });
    }
  }

  items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return items.slice(0, LIMIT);
}

/**
 * Denied/rejected history for managers — not actionable inbox items.
 * Newest first; separate from listNotifications (pending only).
 */
export async function listRejectedItems(
  orgId: string
): Promise<NotificationItem[]> {
  const session = await requireSession();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (!db) throw new Error("Database not configured");

  const tags = await getSessionStaffTags(session);
  const isManager = canManageJobs(session.user);
  const canInventory = canManageClientInventory(session.user, tags);
  if (!isManager && !canInventory) throw new Error("Forbidden");

  const items: NotificationItem[] = [];

  if (isManager) {
    const deniedJobs = await withOrgQuery<
      {
        id: string;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        clientName: string | null;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: jobs.id,
          name: jobs.name,
          createdAt: jobs.createdAt,
          updatedAt: jobs.updatedAt,
          clientName: clientCompanies.name,
        })
        .from(jobs)
        .leftJoin(
          clientCompanies,
          eq(jobs.clientCompanyId, clientCompanies.id)
        )
        .where(and(eq(jobs.orgId, orgId), eq(jobs.status, "denied")))
        .orderBy(desc(jobs.updatedAt))
        .limit(LIMIT)
    );

    for (const row of deniedJobs) {
      items.push({
        id: `denied-draft:${row.id}`,
        kind: "draft_request",
        title: "Denied job request",
        detail: `${row.name} · ${row.clientName ?? "Client"}`,
        href: `/dashboard/jobs/${row.id}`,
        createdAt: row.updatedAt ?? row.createdAt,
      });
    }
  }

  if (canInventory) {
    const deniedInv = await withOrgQuery<
      {
        id: string;
        type: string;
        createdAt: Date;
        reviewedAt: Date | null;
        proposedName: string | null;
        proposedSku: string | null;
        clientName: string | null;
      }[]
    >(orgId, (database) =>
      database
        .select({
          id: clientInventoryRequests.id,
          type: clientInventoryRequests.type,
          createdAt: clientInventoryRequests.createdAt,
          reviewedAt: clientInventoryRequests.reviewedAt,
          proposedName: clientInventoryRequests.proposedName,
          proposedSku: clientInventoryRequests.proposedSku,
          clientName: clientCompanies.name,
        })
        .from(clientInventoryRequests)
        .leftJoin(
          clientCompanies,
          eq(clientInventoryRequests.clientCompanyId, clientCompanies.id)
        )
        .where(
          and(
            eq(clientInventoryRequests.orgId, orgId),
            eq(clientInventoryRequests.status, "denied")
          )
        )
        .orderBy(desc(clientInventoryRequests.reviewedAt))
        .limit(LIMIT)
    );

    for (const row of deniedInv) {
      const label =
        row.proposedName ?? row.proposedSku ?? inventoryTypeLabel(row.type);
      items.push({
        id: `denied-inv:${row.id}`,
        kind: "inventory_request",
        title: `Denied · ${inventoryTypeLabel(row.type)}`,
        detail: `${label} · ${row.clientName ?? "Client"}`,
        href: `/dashboard/inventory?tab=client`,
        createdAt: row.reviewedAt ?? row.createdAt,
        inventoryRequestId: row.id,
      });
    }
  }

  items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  return items.slice(0, LIMIT);
}
