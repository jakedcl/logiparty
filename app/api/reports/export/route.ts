import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canManageJobs } from "@/lib/auth/permissions";
import { exportReportsCsv } from "@/lib/actions/reports";
import { isInvoiceExportDateKey } from "@/lib/commercial/invoice-export-range";
import { dateKeyRange } from "@/lib/jobs/dispatch";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user || !canManageJobs(session.user)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!isInvoiceExportDateKey(from) || !isInvoiceExportDateKey(to)) {
    return NextResponse.json({ error: "Invalid range" }, { status: 400 });
  }

  const range = dateKeyRange(
    from,
    to,
    await getOrgTimeZone(session.user.orgId),
  );
  const csv = await exportReportsCsv(
    session.user.orgId,
    range.start,
    range.end,
  );
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="reports.csv"',
    },
  });
}
