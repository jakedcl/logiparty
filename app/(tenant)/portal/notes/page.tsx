import {
  listPortalClientNotes,
} from "@/lib/actions/client-notes";
import {
  PortalComposeNote,
  PortalNotesList,
} from "@/components/portal/client-notes";
import { PageHeader } from "@/components/ui/page-header";
import { getSessionClientCompany, requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";

export default async function PortalNotesPage() {
  const session = await requireSession();
  const timeZone = await getOrgTimeZone(session.user.orgId);
  const company = await getSessionClientCompany(session);
  const notes = company
    ? await listPortalClientNotes(session.user.orgId)
    : [];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Notes"
        description={`Send a message to ${session.user.orgName}${company ? ` for ${company.name}` : ""}. Not tied to a specific job or inventory item.`}
      />

      {!company ? (
        <p className="app-empty">
          Your account is not linked to a client company yet.
        </p>
      ) : (
        <section className="space-y-3">
          <h2 className="lp-section-title">
            Sent notes
            <span className="lp-section-meta">({notes.length})</span>
          </h2>
          <PortalNotesList notes={notes} timeZone={timeZone} />
          <PortalComposeNote />
        </section>
      )}
    </div>
  );
}
