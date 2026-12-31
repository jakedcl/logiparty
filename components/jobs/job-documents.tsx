import { CollapsibleAdd } from "@/components/jobs/collapsible-add";
import { UploadForm } from "@/components/ui/upload-form";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import { QuietRemove } from "@/components/jobs/quiet-remove";
import {
  deleteJobDocument,
  uploadJobDocument,
  type JobDocumentView,
} from "@/lib/actions/documents";
import { canDeleteJobDocument } from "@/lib/auth/document-permissions";
import type { SessionMembership } from "@/lib/auth/permissions";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function JobDocuments({
  jobId,
  documents: docs,
  canUpload,
  storageConfigured,
  storageDisabledMessage,
  currentUserId,
  viewer,
  uploadHeading = "Upload document",
  uploadFileLabel = "PDF or photo",
}: {
  jobId: string;
  documents: JobDocumentView[];
  canUpload: boolean;
  storageConfigured: boolean;
  /** Shown when uploads are off — must not name vendors. */
  storageDisabledMessage: string;
  currentUserId: string;
  viewer: SessionMembership;
  uploadHeading?: string;
  uploadFileLabel?: string;
}) {
  return (
    <div className="space-y-4">
      {docs.length === 0 ? (
        <p className="text-sm text-[var(--ink-2)]">No documents yet.</p>
      ) : (
        <PlainRows className="lp-rows-flush">
          {docs.map((doc) => (
            <PlainRow
              key={doc.id}
              title={doc.fileName}
              detail={`${doc.uploaderLabel} · ${formatSize(doc.fileSizeBytes)}`}
              aside={
                doc.downloadUrl ? (
                  <a
                    href={doc.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="lp-row-edit"
                    aria-label={`Open ${doc.fileName}`}
                  >
                    Open
                  </a>
                ) : (
                  <span className="lp-row-detail">Unavailable</span>
                )
              }
              action={
                canDeleteJobDocument(viewer, doc, currentUserId) ? (
                  <QuietRemove label="Delete">
                    <form action={deleteJobDocument}>
                      <input type="hidden" name="jobId" value={jobId} />
                      <input type="hidden" name="id" value={doc.id} />
                      <button type="submit">Delete</button>
                    </form>
                  </QuietRemove>
                ) : undefined
              }
            />
          ))}
        </PlainRows>
      )}

      {canUpload && !storageConfigured ? (
        <p className="text-sm text-[var(--ink-2)]">
          {storageDisabledMessage}
        </p>
      ) : null}

      {canUpload && storageConfigured ? (
        <CollapsibleAdd label={uploadHeading}>
          <UploadForm action={uploadJobDocument} className="space-y-3">
            <input type="hidden" name="jobId" value={jobId} />
            <label className="block text-sm text-neutral-600">
              {uploadFileLabel}
              <input
                type="file"
                name="file"
                required
                accept="application/pdf,image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif"
                capture="environment"
                className="mt-2 block w-full text-sm file:mr-3 file:rounded file:border-0 file:bg-neutral-900 file:px-3 file:py-2 file:text-white file:text-sm file:font-medium"
              />
            </label>
            <Button type="submit">Upload document</Button>
          </UploadForm>
        </CollapsibleAdd>
      ) : null}
    </div>
  );
}
