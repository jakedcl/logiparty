import { sendClientNote } from "@/lib/actions/client-notes";
import { Button } from "@/components/ui/button";
import type { ClientNoteView } from "@/lib/actions/client-notes";
import { formatJobDateTime, formatScannableWhen } from "@/lib/format/date";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function preview(body: string, max = 80): string {
  const oneLine = body.replace(/\s+/g, " ").trim();
  if (oneLine.length <= max) return oneLine;
  return `${oneLine.slice(0, max - 1)}…`;
}

function NoteStatus({ readAt }: { readAt: Date | null }) {
  return (
    <span
      className={
        readAt
          ? "inline-block rounded px-1.5 py-0.5 text-xs bg-[var(--lp-panel-fill)] text-[var(--ink-2)]"
          : "inline-block rounded px-1.5 py-0.5 text-xs bg-amber-100 text-amber-900"
      }
    >
      {readAt ? "Read" : "Sent"}
    </span>
  );
}

export function PortalNotesList({
  notes,
  timeZone,
}: {
  notes: ClientNoteView[];
  timeZone: string;
}) {
  if (notes.length === 0) {
    return (
      <p className="app-empty">
        No notes yet. Use + Send a note below to message the warehouse team.
      </p>
    );
  }

  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "subject",
            header: "Subject",
            render: (note) => (
              <TwoLineCell
                primary={note.subject?.trim() || "Note"}
                secondary={preview(note.body, 120)}
              />
            ),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[7rem]",
            render: (note) => <NoteStatus readAt={note.readAt} />,
          },
          {
            id: "sent",
            header: "Sent",
            headerClassName: "w-[8.5rem]",
            align: "right",
            cellClassName: "app-table-meta whitespace-nowrap tabular-nums",
            render: (note) => (
              <time
                dateTime={note.createdAt.toISOString()}
                title={formatJobDateTime(note.createdAt, timeZone)}
              >
                {formatScannableWhen(note.createdAt, timeZone)}
              </time>
            ),
          },
        ]}
        rows={notes}
        getRowKey={(note) => note.id}
        emptyMessage="No notes yet."
        mobileCard={(note) => ({
          topEnd: (
            <time
              dateTime={note.createdAt.toISOString()}
              className="tabular-nums"
              title={formatJobDateTime(note.createdAt, timeZone)}
            >
              {formatScannableWhen(note.createdAt, timeZone)}
            </time>
          ),
          title: note.subject?.trim() || "Note",
          subtitle: preview(note.body, 120),
          footer: <NoteStatus readAt={note.readAt} />,
        })}
      />
    </SurfaceCard>
  );
}

export function PortalComposeNote() {
  return (
    <details className="group border-t border-[var(--line)] pt-4">
      <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="text-[var(--ink-3)] group-open:hidden" aria-hidden>
            +
          </span>
          <span
            className="hidden text-[var(--ink-3)] group-open:inline"
            aria-hidden
          >
            −
          </span>
          Send a note
        </span>
      </summary>
      <div className="mt-3 max-w-xl space-y-3">
        <p className="app-table-meta">
          One-way message to the warehouse team — not tied to a job or
          inventory item. They will see it in their inbox.
        </p>
        <form action={sendClientNote} className="space-y-3">
          <label className="app-label">
            Subject{" "}
            <span className="font-normal text-[var(--ink-3)]">(optional)</span>
            <input
              name="subject"
              placeholder="Short subject"
              maxLength={200}
              className="lp-input mt-1"
            />
          </label>
          <label className="app-label">
            Message
            <textarea
              name="body"
              required
              rows={4}
              placeholder="What should the team know?"
              maxLength={4000}
              className="lp-input mt-1"
            />
          </label>
          <Button type="submit">Send note</Button>
        </form>
      </div>
    </details>
  );
}
