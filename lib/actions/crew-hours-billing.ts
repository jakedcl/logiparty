"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageCommercial, canManageJobs } from "@/lib/auth/permissions";
import { computeCommercialTotals } from "@/lib/commercial/money";
import { allocateDocumentNumber } from "@/lib/commercial/allocate-number";
import {
  buildLaborInvoiceLinesFromActualHours,
  laborActualHoursLineDescription,
  sumActualHours,
  type CrewAssignmentHoursRow,
} from "@/lib/jobs/crew-actual-hours";
import { loadOrganization } from "@/lib/org/organization";
import { withOrgQueries, withOrgQuery } from "@/lib/db";
import type { BatchItem } from "drizzle-orm/batch";
import {
  invoiceLines,
  invoices,
  jobAssignments,
  jobs,
  rateCardLines,
  rateCards,
  type RateCardLine,
} from "@/lib/db/schema";
import { requireSession } from "@/lib/org/context";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { addDaysToDateKey, dateKeyIn } from "@/lib/time/zone";

async function requireJobCommercialManager() {
  const session = await requireSession();
  if (!canManageJobs(session.user) || !canManageCommercial(session.user)) {
    throw new Error("Forbidden");
  }
  return session;
}

async function getJobOrThrow(orgId: string, jobId: string) {
  const rows = await withOrgQuery<(typeof jobs.$inferSelect)[]>(orgId, (database) =>
    database
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)
  );
  if (!rows[0]) throw new Error("Job not found");
  return rows[0];
}

async function loadAssignmentHoursRows(
  orgId: string,
  jobId: string
): Promise<CrewAssignmentHoursRow[]> {
  return withOrgQuery<CrewAssignmentHoursRow[]>(orgId, (database) =>
    database
      .select({
        phase: jobAssignments.phase,
        assignedRole: jobAssignments.assignedRole,
        actualHours: jobAssignments.actualHours,
      })
      .from(jobAssignments)
      .where(
        and(eq(jobAssignments.orgId, orgId), eq(jobAssignments.jobId, jobId))
      )
  );
}

type HourlyRateLinePick = Pick<
  RateCardLine,
  "kind" | "unit" | "laborRole" | "unitPriceCents" | "isActive"
>;

async function loadDefaultRateLines(orgId: string): Promise<HourlyRateLinePick[]> {
  return withOrgQuery<HourlyRateLinePick[]>(orgId, (database) =>
    database
      .select({
        kind: rateCardLines.kind,
        unit: rateCardLines.unit,
        laborRole: rateCardLines.laborRole,
        unitPriceCents: rateCardLines.unitPriceCents,
        isActive: rateCardLines.isActive,
      })
      .from(rateCardLines)
      .innerJoin(rateCards, eq(rateCardLines.rateCardId, rateCards.id))
      .where(
        and(eq(rateCardLines.orgId, orgId), eq(rateCards.orgId, orgId), eq(rateCards.isDefault, true))
      )
  );
}

async function findOrCreateDraftInvoiceForJob(
  orgId: string,
  jobId: string,
  createdBy: string
): Promise<string> {
  const existing = await withOrgQuery<{ id: string }[]>(orgId, (database) =>
    database
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.orgId, orgId),
          eq(invoices.jobId, jobId),
          eq(invoices.status, "draft")
        )
      )
      .orderBy(desc(invoices.updatedAt))
      .limit(1)
  );
  if (existing[0]?.id) return existing[0].id;

  const job = await getJobOrThrow(orgId, jobId);
  const org = await loadOrganization(orgId);
  if (!org) throw new Error("Org not found");

  const now = await getEffectiveNow();
  const issueDate = dateKeyIn(now, org.timeZone);
  const invoiceId = crypto.randomUUID();
  const invoiceNumber = await allocateDocumentNumber(orgId, "invoice");

  await withOrgQuery(orgId, (database) =>
    database.insert(invoices).values({
      id: invoiceId,
      orgId,
      clientCompanyId: job.clientCompanyId,
      jobId,
      quoteId: job.quoteId,
      invoiceNumber,
      status: "draft",
      issueDate,
      dueDate: addDaysToDateKey(issueDate, org.paymentTermsDays),
      subtotalCents: 0,
      taxCents: 0,
      totalCents: 0,
      createdBy,
      createdAt: now,
      updatedAt: now,
    })
  );
  return invoiceId;
}

export async function getJobActualHoursLaborSummary(orgId: string, jobId: string) {
  const session = await requireSession();
  if (session.user.orgId !== orgId || !canManageCommercial(session.user)) {
    throw new Error("Forbidden");
  }
  const assignmentRows = await loadAssignmentHoursRows(orgId, jobId);
  const rateLines = await loadDefaultRateLines(orgId);
  const drafts = buildLaborInvoiceLinesFromActualHours({
    assignments: assignmentRows,
    rateLines,
  });
  return {
    totalHours: sumActualHours(assignmentRows),
    suggestedLineCount: drafts.length,
  };
}

export async function addLaborFromActualHoursToDraftInvoice(formData: FormData) {
  const jobId = String(formData.get("jobId") ?? "").trim();
  const invoiceIdHint = String(formData.get("invoiceId") ?? "").trim();
  if (!jobId) throw new Error("Missing job");

  const session = await requireJobCommercialManager();
  const orgId = session.user.orgId;
  await getJobOrThrow(orgId, jobId);

  const assignmentRows = await loadAssignmentHoursRows(orgId, jobId);
  const rateLines = await loadDefaultRateLines(orgId);
  const drafts = buildLaborInvoiceLinesFromActualHours({
    assignments: assignmentRows,
    rateLines,
  });
  if (drafts.length === 0) {
    throw new Error(
      "No actual hours to bill — enter hours on crew assignments first"
    );
  }

  let invoiceId: string;
  if (invoiceIdHint) {
    const inv = await withOrgQuery<{ id: string; status: string; jobId: string | null }[]>(
      orgId,
      (database) =>
        database
          .select({
            id: invoices.id,
            status: invoices.status,
            jobId: invoices.jobId,
          })
          .from(invoices)
          .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceIdHint)))
          .limit(1)
    );
    if (!inv[0] || inv[0].status !== "draft" || inv[0].jobId !== jobId) {
      throw new Error("Invoice not found or not a draft for this job");
    }
    invoiceId = invoiceIdHint;
  } else {
    invoiceId = await findOrCreateDraftInvoiceForJob(
      orgId,
      jobId,
      session.user.id
    );
  }

  const existingLines = await withOrgQuery<(typeof invoiceLines.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoiceLines)
        .where(
          and(eq(invoiceLines.invoiceId, invoiceId), eq(invoiceLines.orgId, orgId))
        )
  );

  const existingByDescription = new Map(
    existingLines.map((line) => [line.description, line])
  );

  let maxSort = existingLines.reduce((m, l) => Math.max(m, l.sortOrder), -1);
  const inserts: (typeof invoiceLines.$inferInsert)[] = [];
  const updates: { id: string; values: Partial<typeof invoiceLines.$inferInsert> }[] =
    [];

  for (const draft of drafts) {
    const description = laborActualHoursLineDescription(
      draft.phase,
      draft.assignedRole
    );
    const existing = existingByDescription.get(description);
    if (existing) {
      updates.push({
        id: existing.id,
        values: {
          kind: draft.kind,
          description: draft.description,
          quantity: draft.quantity,
          unit: draft.unit,
          unitPriceCents: draft.unitPriceCents,
          lineTotalCents: draft.lineTotalCents,
          taxable: draft.taxable,
        },
      });
    } else {
      maxSort += 1;
      inserts.push({
        id: crypto.randomUUID(),
        orgId,
        invoiceId,
        sortOrder: maxSort,
        kind: draft.kind,
        description: draft.description,
        quantity: draft.quantity,
        unit: draft.unit,
        unitPriceCents: draft.unitPriceCents,
        lineTotalCents: draft.lineTotalCents,
        taxable: draft.taxable,
      });
    }
  }

  await withOrgQueries(orgId, (database) => {
    const batch: BatchItem<"pg">[] = [
      ...updates.map((u) =>
        database
          .update(invoiceLines)
          .set(u.values)
          .where(and(eq(invoiceLines.id, u.id), eq(invoiceLines.orgId, orgId)))
      ),
      ...(inserts.length > 0 ? [database.insert(invoiceLines).values(inserts)] : []),
      activityLogInsert(database, {
        orgId,
        userId: session.user.id,
        action: "Added labor lines from actual crew hours",
        entityType: "invoice",
        entityId: invoiceId,
        jobId,
        metadata: {
          lineCount: drafts.length,
          phases: drafts.map((d) => d.phase),
        },
      }),
    ];
    return batch as [BatchItem<"pg">, ...BatchItem<"pg">[]];
  });

  const allLines = await withOrgQuery<(typeof invoiceLines.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoiceId))
  );
  const org = await loadOrganization(orgId);
  if (!org) throw new Error("Org not found");
  const totals = computeCommercialTotals({
    lines: allLines.map((l) => ({
      lineTotalCents: l.lineTotalCents,
      taxable: l.taxable,
      kind: l.kind,
    })),
    defaultTaxRateBps: org.defaultTaxRateBps,
  });

  const updatedAt = await getEffectiveNow();
  await withOrgQuery(orgId, (database) =>
    database
      .update(invoices)
      .set({
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        updatedAt,
      })
      .where(eq(invoices.id, invoiceId))
  );

  revalidatePath(`/dashboard/jobs/${jobId}`);
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  redirect(`/dashboard/invoices/${invoiceId}`);
}