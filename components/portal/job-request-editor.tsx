"use client";

import type { ReactNode } from "react";
import { JobRequestFields } from "@/components/portal/job-request-fields";
import { ActionForm } from "@/components/ui/action-form";
import { EditFormActions, ViewEdit } from "@/components/ui/view-edit";
import { updateJobRequest } from "@/lib/actions/portal-jobs";
import type { PortalJob } from "@/lib/jobs/portal-notes";
import { toDateTimeLocalValue } from "@/lib/time/zone";

/** Request details with an Edit button, while the request is still a draft. */
export function JobRequestEditor({
  job,
  timeZone,
  children,
}: {
  job: Pick<
    PortalJob,
    | "id"
    | "name"
    | "jobStart"
    | "jobEnd"
    | "clientPocName"
    | "clientPocPhone"
    | "notes"
    | "clientOwnsNotes"
    | "updatedAt"
  >;
  timeZone: string;
  children: ReactNode;
}) {
  return (
    <ViewEdit
      editLabel="Edit request"
      view={children}
      edit={({ onCancel }) => (
        <ActionForm
          action={async (formData) => {
            const refused = await updateJobRequest(formData);
            if (refused) return refused;
            onCancel();
          }}
          className="space-y-3"
        >
          <input type="hidden" name="id" value={job.id} />
          <input
            type="hidden"
            name="openedAt"
            value={job.updatedAt.toISOString()}
          />
          <JobRequestFields
            values={{
              name: job.name,
              jobStart: toDateTimeLocalValue(job.jobStart, timeZone),
              jobEnd: toDateTimeLocalValue(job.jobEnd, timeZone),
              clientPocName: job.clientPocName ?? "",
              clientPocPhone: job.clientPocPhone ?? "",
              notes: job.notes ?? "",
            }}
            showNotes={job.clientOwnsNotes}
          />
          <EditFormActions onCancel={onCancel} saveLabel="Save changes" />
        </ActionForm>
      )}
    />
  );
}
