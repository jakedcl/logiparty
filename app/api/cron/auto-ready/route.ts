import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, withOrgQuery } from "@/lib/db";
import { jobs, organizations } from "@/lib/db/schema";
import { markOverdueInvoices } from "@/lib/commercial/overdue";
import { maybePromoteJobToReady } from "@/lib/jobs/auto-ready";
import { isNorthlineSandboxFeaturesEnabled } from "@/lib/northline-sandbox/sandbox-mode";

/**
 * Daily batch: marks late invoices overdue, then auto-readies jobs. Protect with CRON_SECRET header when set.
 * Authorization: Authorization: Bearer <CRON_SECRET>
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (process.env.VERCEL_ENV === "production" && !secret) {
    return NextResponse.json({ error: "Cron not configured" }, { status: 503 });
  }
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!db) {
    return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  }

  if (isNorthlineSandboxFeaturesEnabled()) {
    return NextResponse.json({
      ok: true,
      promoted: 0,
      skipped: "northline-sandbox-cron-disabled",
    });
  }

  const orgs = await db.select({ id: organizations.id, timeZone: organizations.timeZone }).from(organizations);
  let promoted = 0;
  let overdue = 0;
  let overdueFailed = 0;

  // First and per org, so neither another org nor a job error can skip it.
  for (const org of orgs) {
    try {
      overdue += await markOverdueInvoices(org.id, org.timeZone);
    } catch (err) {
      overdueFailed += 1;
      console.error(`[cron] overdue invoices failed for org ${org.id}:`, err);
    }
  }

  for (const org of orgs) {
    const upcoming = await withOrgQuery<{ id: string; createdBy: string | null }[]>(
      org.id,
      (database) =>
        database
          .select({ id: jobs.id, createdBy: jobs.createdBy })
          .from(jobs)
          .where(and(eq(jobs.orgId, org.id), eq(jobs.status, "upcoming")))
    );

    for (const job of upcoming) {
      if (!job.createdBy) continue;
      const ok = await maybePromoteJobToReady({
        orgId: org.id,
        jobId: job.id,
        actorUserId: job.createdBy,
      });
      if (ok) promoted += 1;
    }
  }

  // A failed run should show as failed; the next one picks up what is left.
  return NextResponse.json(
    { ok: overdueFailed === 0, promoted, overdue, overdueFailed },
    { status: overdueFailed === 0 ? 200 : 500 }
  );
}
