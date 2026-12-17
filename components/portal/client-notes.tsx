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

export function PortalNotesList({ notes }: { notes: ClientNoteView[] }) {
  if (notes.length === 0) {
    return (
      <p className="text-sm text-neutral-500 py-4">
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
            render: (note) =>
              note.subject?.trim() ? (
                note.subject
              ) : (
                <span className="text-neutral-400">—</span>
              ),
          },
          {
            id: "message",
            header: "Message",
            render: (note) => (
              <span className="line-clamp-2 text-neutral-700">
                {preview(note.body, 120)}
              </span>
            ),
          },
          {
            id: "status",
            header: "Status",
            headerClassName: "w-[7rem]",
            render: (note) => (
              <span
                className={
                  note.readAt
                    ? "inline-block rounded px-1.5 py-0.5 text-xs bg-neutral-100 text-neutral-600"
                    : "inline-block rounded px-1.5 py-0.5 text-xs bg-amber-100 text-amber-900"
                }
              >
                {note.readAt ? "Read" : "Sent"}
              </span>
            ),
          },
          {
            id: "sent",
            header: "Sent",
            headerClassName: "w-[8.5rem]",
            align: "right",
            cellClassName: "text-xs text-neutral-400 whitespace-nowrap tabular-nums",
            render: (note) => (
              <time
                dateTime={note.createdAt.toISOString()}
                title={formatJobDateTime(note.createdAt)}
              >
                {formatScannableWhen(note.createdAt)}
              </time>
            ),
          },
        ]}
        rows={notes}
        getRowKey={(note) => note.id}
        mobileCard={(note) => ({
          topEnd: (
            <time
              dateTime={note.createdAt.toISOString()}
              className="tabular-nums"
              title={formatJobDateTime(note.createdAt)}
            >
              {formatScannableWhen(note.createdAt)}
            </time>
          ),
          title: note.subject?.trim() || "Note",
          subtitle: (
            <TwoLineCell
              primary={preview(note.body, 120)}
              secondary={note.readAt ? "Read" : "Sent"}
            />
          ),
        })}
      />
    </SurfaceCard>
  );
}

export function PortalComposeNote() {
  return (
    <details className="group border-t border-neutral-200 pt-4">
      <summary className="cursor-pointer list-none text-sm text-neutral-600 hover:text-neutral-900 select-none [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="text-neutral-400 group-open:hidden" aria-hidden>
            +
          </span>
          <span
            className="hidden text-neutral-400 group-open:inline"
            aria-hidden
          >
            −
          </span>
          Send a note
        </span>
      </summary>
      <div className="mt-3 max-w-xl space-y-3">
        <p className="text-xs text-neutral-500">
          One-way message to the warehouse team — not tied to a job or
          inventory item. They will see it in their inbox.
        </p>
        <form action={sendClientNote} className="space-y-3">
          <label className="block text-xs text-neutral-500">
            Subject{" "}
            <span className="text-neutral-400 font-normal">(optional)</span>
            <input
              name="subject"
              placeholder="Short subject"
              maxLength={200}
              className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
            />
          </label>
          <label className="block text-xs text-neutral-500">
            Message
            <textarea
              name="body"
              required
              rows={4}
              placeholder="What should the team know?"
              maxLength={4000}
              className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
            />
          </label>
          <Button type="submit">Send note</Button>
        </form>
      </div>
    </details>
  );
}