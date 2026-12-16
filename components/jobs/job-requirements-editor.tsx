"use client";

import { updateJobRequirements } from "@/lib/actions/jobs";
import {
  JOB_DELIVERY_TYPES,
  type JobDeliveryType,
} from "@/lib/db/schema";
import { jobDeliveryTypeLabel } from "@/lib/jobs/requirements";
import {
  DetailFields,
  EditFormActions,
  ViewEdit,
} from "@/components/ui/view-edit";

export type JobRequirementsEditorProps = {
  job: {
    id: string;
    coiRequired: boolean;
    coiReceived: boolean;
    deliveryType: JobDeliveryType | null;
    boothOrRoom: string | null;
    venueLogisticsNotes: string | null;
  };
};

function yesNo(value: boolean) {
  return value ? "Yes" : "No";
}

export function JobRequirementsEditor({ job }: JobRequirementsEditorProps) {
  return (
    <ViewEdit
      editLabel="Edit"
      variant="inline"
      view={
        <DetailFields
          rows={[
            { label: "COI required", value: yesNo(job.coiRequired) },
            {
              label: "COI received",
              value: (
                <span>
                  {yesNo(job.coiReceived)}
                  <span className="block text-xs text-neutral-500 font-normal mt-0.5">
                    Upload PDFs in{" "}
                    <a
                      href="#job-documents"
                      className="underline hover:text-neutral-800"
                    >
                      Documents
                    </a>{" "}
                    below.
                  </span>
                </span>
              ),
            },
            {
              label: "Delivery type",
              value: jobDeliveryTypeLabel(job.deliveryType),
            },
            { label: "Booth / room", value: job.boothOrRoom?.trim() || null },
            {
              label: "Venue logistics (staff)",
              value: job.venueLogisticsNotes?.trim() ? (
                <span className="whitespace-pre-wrap">
                  {job.venueLogisticsNotes}
                </span>
              ) : null,
            },
          ]}
        />
      }
      edit={({ onCancel }) => (
        <form
          action={async (formData) => {
            await updateJobRequirements(formData);
            onCancel();
          }}
          className="space-y-3"
        >
          <input type="hidden" name="id" value={job.id} />
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="coiRequired"
              defaultChecked={job.coiRequired}
              className="rounded border-neutral-300"
            />
            COI required
          </label>
          <label className="flex items-start gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              name="coiReceived"
              defaultChecked={job.coiReceived}
              className="mt-0.5 rounded border-neutral-300"
            />
            <span>
              COI received
              <span className="block text-xs text-neutral-500 font-normal mt-0.5">
                Upload the COI PDF in the{" "}
                <a href="#job-documents" className="underline hover:text-neutral-800">
                  Documents
                </a>{" "}
                section below (not auto-detected).
              </span>
            </span>
          </label>
          <label className="block text-sm text-neutral-600">
            Delivery type
            <select
              name="deliveryType"
              defaultValue={job.deliveryType ?? ""}
              className="mt-1 w-full border rounded px-3 py-2 text-sm bg-white"
            >
              <option value="">Not set</option>
              {JOB_DELIVERY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {jobDeliveryTypeLabel(t)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-neutral-600">
            Booth / room number
            <input
              name="boothOrRoom"
              defaultValue={job.boothOrRoom ?? ""}
              placeholder="e.g. Hall B · 1842"
              className="mt-1 w-full border rounded px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-sm text-neutral-600">
            Venue logistics notes (staff only)
            <textarea
              name="venueLogisticsNotes"
              rows={3}
              defaultValue={job.venueLogisticsNotes ?? ""}
              placeholder="Dock door, freight elevator, move-in restrictions…"
              className="mt-1 w-full border rounded px-3 py-2 text-sm"
            />
          </label>
          <EditFormActions onCancel={onCancel} saveLabel="Save requirements" />
        </form>
      )}
    />
  );
}