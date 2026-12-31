import { SetBreadcrumbTitle } from "@/components/layout/breadcrumb-title";
import { getInvoiceDetail } from "@/lib/actions/invoices";
import { requireSession } from "@/lib/org/context";

export default async function InvoiceDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  const detail = await getInvoiceDetail(session.user.orgId, id).catch(
    () => null
  );
  const title = detail?.invoice?.invoiceNumber || "Invoice";
  return (
    <>
      <SetBreadcrumbTitle title={title} />
      {children}
    </>
  );
}
