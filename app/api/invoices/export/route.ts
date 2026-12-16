import { NextResponse } from "next/server";
import { exportInvoicesCsv } from "@/lib/actions/invoice-export";
import { auth } from "@/lib/auth";
import { canManageCommercial } from "@/lib/auth/permissions";
import { isInvoiceExportDateKey } from "@/lib/commercial/invoice-export-range";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user || !canManageCommercial(session.user)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  if (!isInvoiceExportDateKey(from) || !isInvoiceExportDateKey(to)) {
    return NextResponse.json({ error: "Invalid range" }, { status: 400 });
  }

  try {
    const csv = await exportInvoicesCsv(session.user.orgId, from, to);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="invoices-${from}-${to}.csv"`,
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Export failed";
    const status = message.includes("Invalid") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}