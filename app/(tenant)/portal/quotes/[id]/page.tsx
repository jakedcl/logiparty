import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  getQuoteDetail,
  getQuotePdfUrl,
  respondToQuote,
} from "@/lib/actions/quotes";
import { formatCents } from "@/lib/commercial/money";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";

type Props = { params: Promise<{ id: string }> };

export default async function PortalQuoteDetailPage({ params }: Props) {
  const { id } = await params;
  const session = await requireSession();
  if (!session.user.isClient) redirect("/portal");

  const orgId = session.user.orgId;
  const timeZone = await getOrgTimeZone(orgId);
  const detail = await getQuoteDetail(orgId, id, true);
  if (!detail) notFound();

  const { quote, lines, response } = detail;
  const canRespond = quote.status === "sent";
  const pdfUrl = await getQuotePdfUrl(orgId, id).catch(() => null);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/portal/quotes"
          className="text-sm text-[var(--ink-2)] hover:text-[var(--ink)]"
        >
          ← Quotes
        </Link>
        <p className="app-table-meta mt-2 font-mono">{quote.quoteNumber}</p>
        <PageHeader
          title={quote.title}
          description={<StatusBadge status={quote.status} kind="quote" />}
        />
      </div>

      {pdfUrl && !pdfUrl.startsWith("data:") && (
        <a href={pdfUrl} className="lp-link-quiet text-sm" target="_blank" rel="noreferrer">
          Download PDF
        </a>
      )}

      <table className="w-full text-sm">
        <tbody>
          {lines.map((line) => (
            <tr key={line.id} className="border-b border-[var(--line)]">
              <td className="py-2">{line.description}</td>
              <td className="py-2 text-right tabular-nums">
                {formatCents(line.lineTotalCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm font-medium text-right">
        Total {formatCents(quote.totalCents)}
      </p>

      {quote.notesClient && (
        <p className="text-sm text-[var(--ink-2)] border border-[var(--line)] rounded-md p-3">
          {quote.notesClient}
        </p>
      )}

      {response && (
        <p className="text-sm">
          You {response.decision === "approved" ? "approved" : "declined"} as{" "}
          {response.signerName} on {response.respondedAt.toLocaleString(undefined, { timeZone })}.
        </p>
      )}

      {canRespond && (
        <div className="space-y-4 border-t border-[var(--line)] pt-4">
          <p className="text-sm text-[var(--ink-2)]">
            Type your full name to approve or decline this quote.
          </p>
          <form
            action={respondToQuote.bind(null, orgId, id)}
            className="space-y-3 max-w-md"
          >
            <input type="hidden" name="decision" value="approved" />
            <label className="app-label">
              Your name
              <input
                name="signerName"
                required
                className="lp-input mt-1"
              />
            </label>
            <Button type="submit">Approve quote</Button>
          </form>
          <form
            action={respondToQuote.bind(null, orgId, id)}
            className="space-y-3 max-w-md"
          >
            <input type="hidden" name="decision" value="declined" />
            <label className="app-label">
              Your name
              <input
                name="signerName"
                required
                className="lp-input mt-1"
              />
            </label>
            <label className="app-label">
              Reason (optional)
              <textarea
                name="declineReason"
                rows={2}
                className="lp-input mt-1"
              />
            </label>
            <Button type="submit" variant="secondary">
              Decline
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
