"use server";

import { and, asc, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activityLogInsert } from "@/lib/activity/log";
import { canManageJobs } from "@/lib/auth/permissions";
import { computeCommercialTotals } from "@/lib/commercial/money";
import { allocateDocumentNumber } from "@/lib/commercial/allocate-number";
import { loadOrganization } from "@/lib/org/organization";
import { withOrgQueries, withOrgQuery } from "@/lib/db";
import type { BatchItem } from "drizzle-orm/batch";
import {
  buildDamageLossInvoiceLines,
  parseReturnCount,
  reconcileReturnCounts,
} from "@/lib/jobs/return-checkin";
import {
  clientInventoryItems,
  inventoryItems,
  invoiceLines,
  invoices,
  jobInventoryLines,
  jobs,
} from "@/lib/db/schema";
import { requireSession } from "@/lib/org/context";
import { dateKeyIn } from "@/lib/time/zone";
import {
  assertAllowedImageUpload,
  deleteJobObject,
  isStorageConfigured,
  putJobObject,
} from "@/lib/storage/r2";

async function requireJobManager(orgId: string) {
  const session = await requireSession();
  if (session.user.orgId !== orgId) throw new Error("Forbidden");
  if (!canManageJobs(session.user)) throw new Error("Forbidden");
  return session;
}

async function getJobOrThrow(orgId: string, jobId: string) {
  const [job] = await withOrgQuery<(typeof jobs.$inferSelect)[]>(orgId, (database) =>
    database
      .select()
      .from(jobs)
      .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId)))
      .limit(1)
  );
  if (!job) throw new Error("Job not found");
  return job;
}

export type JobReturnCheckinLineView = {
  id: string;
  itemSku: string | null;
  itemName: string;
  quantityLoaded: number;
  quantityReturned: number;
  quantityMissing: number;
  quantityDamaged: number;
  returnNotes: string | null;
  damagePhotoUrl: string | null;
  returnCheckedInAt: Date | null;
};

export async function listJobReturnCheckinLines(
  orgId: string,
  jobId: string
): Promise<JobReturnCheckinLineView[]> {
  await requireJobManager(orgId);
  await getJobOrThrow(orgId, jobId);

  const lines = await withOrgQuery<(typeof jobInventoryLines.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(jobInventoryLines)
        .where(
          and(eq(jobInventoryLines.jobId, jobId), eq(jobInventoryLines.orgId, orgId))
        )
        .orderBy(asc(jobInventoryLines.itemType))
  );

  const [clientItems, orgItems] = await Promise.all([
    withOrgQuery<(typeof clientInventoryItems.$inferSelect)[]>(orgId, (database) =>
      database
        .select()
        .from(clientInventoryItems)
        .where(eq(clientInventoryItems.orgId, orgId))
    ),
    withOrgQuery<(typeof inventoryItems.$inferSelect)[]>(orgId, (database) =>
      database.select().from(inventoryItems).where(eq(inventoryItems.orgId, orgId))
    ),
  ]);

  const clientById = new Map(clientItems.map((i) => [i.id, i]));
  const orgById = new Map(orgItems.map((i) => [i.id, i]));

  const views: JobReturnCheckinLineView[] = [];
  for (const line of lines) {
    let itemName = "Unknown item";
    let itemSku: string | null = null;
    if (line.itemType === "client" && line.clientItemId) {
      const item = clientById.get(line.clientItemId);
      itemName = item?.name ?? itemName;
      itemSku = item?.sku ?? null;
    } else if (line.orgItemId) {
      const item = orgById.get(line.orgItemId);
      itemName = item?.name ?? itemName;
      itemSku = item?.sku ?? null;
    }

    let damagePhotoUrl: string | null = null;
    if (line.damagePhotoStorageKey) {
      const { resolveObjectDownloadUrl } = await import(
        "@/lib/storage/resolve-object-url"
      );
      damagePhotoUrl = await resolveObjectDownloadUrl(
        line.damagePhotoStorageKey
      );
    }

    views.push({
      id: line.id,
      itemSku,
      itemName,
      quantityLoaded: line.quantityLoaded,
      quantityReturned: line.quantityReturned,
      quantityMissing: line.quantityMissing,
      quantityDamaged: line.quantityDamaged,
      returnNotes: line.returnNotes,
      damagePhotoUrl,
      returnCheckedInAt: line.returnCheckedInAt,
    });
  }
  return views;
}

export async function saveJobInventoryReturnCheckin(formData: FormData) {
  const jobId = String(formData.get("jobId") ?? "");
  const lineId = String(formData.get("lineId") ?? "");
  if (!jobId || !lineId) throw new Error("Missing job or line");

  const orgId = (await requireSession()).user.orgId;
  const session = await requireJobManager(orgId);
  await getJobOrThrow(orgId, jobId);

  const [line] = await withOrgQuery<(typeof jobInventoryLines.$inferSelect)[]>(
    orgId,
    (database) =>
      database
        .select()
        .from(jobInventoryLines)
        .where(
          and(
            eq(jobInventoryLines.id, lineId),
            eq(jobInventoryLines.jobId, jobId),
            eq(jobInventoryLines.orgId, orgId)
          )
        )
        .limit(1)
  );
  if (!line) throw new Error("Inventory line not found");
  if (line.quantityLoaded <= 0) {
    throw new Error("Nothing was loaded on this line — set loaded quantity first");
  }

  const quantityReturned = parseReturnCount(formData.get("quantityReturned"), "Returned");
  const quantityMissing = parseReturnCount(formData.get("quantityMissing"), "Missing");
  const quantityDamaged = parseReturnCount(formData.get("quantityDamaged"), "Damaged");
  const reconciliation = reconcileReturnCounts({
    quantityLoaded: line.quantityLoaded,
    quantityReturned,
    quantityMissing,
    quantityDamaged,
  });

  const returnNotesRaw = String(formData.get("returnNotes") ?? "").trim();
  const returnNotes = returnNotesRaw.length > 0 ? returnNotesRaw : null;

  let damagePhotoStorageKey = line.damagePhotoStorageKey;
  const removePhoto = formData.get("removeDamagePhoto") === "1";
  const damagePhoto = formData.get("damagePhoto");

  if (removePhoto && damagePhotoStorageKey) {
    const previous = damagePhotoStorageKey;
    damagePhotoStorageKey = null;
    try {
      await deleteJobObject(previous);
    } catch {
      // best-effort
    }
  }

  if (damagePhoto instanceof File && damagePhoto.size > 0) {
    if (!isStorageConfigured()) {
      throw new Error("File storage is not configured");
    }
    assertAllowedImageUpload(damagePhoto);
    const uploaded = await putJobObject({
      orgId,
      jobId,
      documentId: `${lineId}-return-damage`,
      file: damagePhoto,
    });
    if (damagePhotoStorageKey && damagePhotoStorageKey !== uploaded.storageKey) {
      try {
        await deleteJobObject(damagePhotoStorageKey);
      } catch {
        // best-effort
      }
    }
    damagePhotoStorageKey = uploaded.storageKey;
  }

  const now = new Date();
  await withOrgQueries(orgId, (database) => [
    database
      .update(jobInventoryLines)
      .set({
        quantityReturned: reconciliation.quantityReturned,
        quantityMissing: reconciliation.quantityMissing,
        quantityDamaged: reconciliation.quantityDamaged,
        returnNotes,
        damagePhotoStorageKey,
        returnCheckedInAt: now,
      })
      .where(
        and(
          eq(jobInventoryLines.id, lineId),
          eq(jobInventoryLines.orgId, orgId),
          eq(jobInventoryLines.jobId, jobId)
        )
      ),
    activityLogInsert(database, {
      orgId,
      userId: session.user.id,
      action: reconciliation.isFull
        ? "Completed strike return check-in for an inventory line"
        : "Saved partial strike return check-in for an inventory line",
      entityType: "job_inventory_line",
      entityId: lineId,
      jobId,
      metadata: {
        quantityReturned: reconciliation.quantityReturned,
        quantityMissing: reconciliation.quantityMissing,
        quantityDamaged: reconciliation.quantityDamaged,
        quantityLoaded: line.quantityLoaded,
        isFull: reconciliation.isFull,
      },
    }),
  ]);

  revalidatePath(`/dashboard/jobs/${jobId}`);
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

  const due = new Date();
  due.setDate(due.getDate() + org.paymentTermsDays);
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
      dueDate: dateKeyIn(due),
      subtotalCents: 0,
      taxCents: 0,
      totalCents: 0,
      createdBy,
    })
  );
  return invoiceId;
}

export async function addMissingDamagedToDraftInvoice(formData: FormData) {
  const jobId = String(formData.get("jobId") ?? "");
  if (!jobId) throw new Error("Missing job");

  const orgId = (await requireSession()).user.orgId;
  const session = await requireJobManager(orgId);
  await getJobOrThrow(orgId, jobId);

  const checkinLines = await listJobReturnCheckinLines(orgId, jobId);
  const drafts = buildDamageLossInvoiceLines(
    checkinLines.map((l) => ({
      jobInventoryLineId: l.id,
      itemSku: l.itemSku,
      itemName: l.itemName,
      quantityMissing: l.quantityMissing,
      quantityDamaged: l.quantityDamaged,
    }))
  );
  if (drafts.length === 0) {
    throw new Error("No missing or damaged units to add — save return check-in first");
  }

  const invoiceId = await findOrCreateDraftInvoiceForJob(
    orgId,
    jobId,
    session.user.id
  );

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

  const existingDamageByInvLine = new Map(
    existingLines
      .filter((l) => l.kind === "damage_loss" && l.jobInventoryLineId)
      .map((l) => [l.jobInventoryLineId!, l])
  );

  const org = await loadOrganization(orgId);
  if (!org) throw new Error("Org not found");

  let maxSort = existingLines.reduce((m, l) => Math.max(m, l.sortOrder), -1);
  const inserts: (typeof invoiceLines.$inferInsert)[] = [];
  const updates: { id: string; values: Partial<typeof invoiceLines.$inferInsert> }[] =
    [];

  for (const draft of drafts) {
    const existing = existingDamageByInvLine.get(draft.jobInventoryLineId);
    if (existing) {
      updates.push({
        id: existing.id,
        values: {
          description: draft.description,
          quantity: draft.quantity,
          unitPriceCents: 0,
          lineTotalCents: 0,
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
        unitPriceCents: 0,
        lineTotalCents: 0,
        taxable: true,
        jobInventoryLineId: draft.jobInventoryLineId,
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
        action: "Added missing/damaged return lines to draft invoice",
        entityType: "invoice",
        entityId: invoiceId,
        jobId,
        metadata: {
          lineCount: drafts.length,
          jobInventoryLineIds: drafts.map((d) => d.jobInventoryLineId),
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
  const totals = computeCommercialTotals({
    lines: allLines.map((l) => ({
      lineTotalCents: l.lineTotalCents,
      taxable: l.taxable,
      kind: l.kind,
    })),
    defaultTaxRateBps: org.defaultTaxRateBps,
  });

  await withOrgQuery(orgId, (database) =>
    database
      .update(invoices)
      .set({
        subtotalCents: totals.subtotalCents,
        taxCents: totals.taxCents,
        totalCents: totals.totalCents,
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId))
  );

  revalidatePath(`/dashboard/jobs/${jobId}`);
  revalidatePath(`/dashboard/invoices/${invoiceId}`);
  redirect(`/dashboard/invoices/${invoiceId}`);
}