import { SetBreadcrumbTitle } from "@/components/layout/breadcrumb-title";
import { getQuoteDetail } from "@/lib/actions/quotes";
import { requireSession } from "@/lib/org/context";

export default async function QuoteDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireSession();
  const detail = await getQuoteDetail(session.user.orgId, id).catch(() => null);
  const title = detail?.quote.quoteNumber || detail?.quote.title || "Quote";
  return (
    <>
      <SetBreadcrumbTitle title={title} />
      {children}
    </>
  );
}
