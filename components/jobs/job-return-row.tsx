"use client";

import { startTransition, useState } from "react";
import { JobItemPhoto } from "@/components/jobs/job-item-photo";
import { Button } from "@/components/ui/button";
import { PlainRow } from "@/components/ui/plain-rows";
import { UploadForm } from "@/components/ui/upload-form";
import {
  saveJobInventoryReturnCheckin,
  type JobReturnCheckinLineView,
} from "@/lib/actions/job-return-checkin";
import { quantityStillOut } from "@/lib/jobs/out-late";

type Props = {
  jobId: string;
  line: JobReturnCheckinLineView;
  photoUrl: string | null;
  detail: string;
  /** "Dec 20, 2026, 4:10 PM", already in the workspace time zone. */
  savedAt: string | null;
  /** Goods should be back by now, so anything out is a problem. */
  overdue: boolean;
  storageConfigured: boolean;
  photoDisabledMessage: string;
  readOnly: boolean;
};

const COUNTS = [
  ["quantityReturned", "Returned"],
  ["quantityMissing", "Missing"],
  ["quantityDamaged", "Damaged"],
] as const;

/** One item coming back from a job. The check-in form opens inside its row. */
export function JobReturnRow({
  jobId,
  line,
  photoUrl,
  detail,
  savedAt,
  overdue,
  storageConfigured,
  photoDisabledMessage,
  readOnly,
}: Props) {
  const [open, setOpen] = useState(false);
  const out = quantityStillOut(line);
  const lost = [
    line.quantityMissing > 0 ? `${line.quantityMissing} missing` : "",
    line.quantityDamaged > 0 ? `${line.quantityDamaged} damaged` : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <PlainRow
      lead={<JobItemPhoto url={photoUrl} />}
      title={line.itemName}
      detail={detail}
      aside={
        <>
          <span className="lp-row-aside-main tabular-nums">
            {line.quantityReturned} of {line.quantityLoaded} back
          </span>
          {out > 0 ? (
            <span className={overdue ? "lp-row-problem" : "lp-row-detail"}>
              {out} still out
            </span>
          ) : null}
          {lost ? <span className="lp-row-problem">{lost}</span> : null}
        </>
      }
      action={
        readOnly ? undefined : (
          <Button
            type="button"
            variant={out > 0 ? "outline" : "ghost"}
            size="sm"
            aria-expanded={open}
            aria-label={
              open
                ? `Close check-in for ${line.itemName}`
                : `${out > 0 ? "Check in" : "Edit check-in for"} ${line.itemName}`
            }
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Close" : out > 0 ? "Check in" : "Edit"}
          </Button>
        )
      }
    >
      {line.returnNotes && !open ? (
        <p className="lp-row-detail whitespace-pre-wrap">{line.returnNotes}</p>
      ) : null}
      {open ? (
        <UploadForm
          action={async (formData) => {
            const refused = await saveJobInventoryReturnCheckin(formData);
            if (refused) return refused;
            // Close together with the new counts, not a moment before them.
            startTransition(() => setOpen(false));
          }}
          className="lp-row-form"
        >
          <input type="hidden" name="jobId" value={jobId} />
          <input type="hidden" name="lineId" value={line.id} />
          <div className="grid max-w-72 grid-cols-3 gap-2">
            {COUNTS.map(([name, label]) => (
              <label key={name} className="text-sm text-[var(--ink-2)]">
                {label}
                <input
                  name={name}
                  type="number"
                  min={0}
                  max={line.quantityLoaded}
                  required
                  defaultValue={line[name]}
                  className="mt-1 block w-full rounded border border-[var(--line)] px-2 py-1.5 text-base tabular-nums md:text-sm"
                  inputMode="numeric"
                />
              </label>
            ))}
          </div>
          <label className="block text-sm text-[var(--ink-2)]">
            Note (optional)
            <textarea
              name="returnNotes"
              rows={2}
              defaultValue={line.returnNotes ?? ""}
              className="mt-1 w-full rounded border border-[var(--line)] px-2 py-1.5 text-base md:text-sm"
            />
          </label>
          {line.damagePhotoUrl ? (
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={line.damagePhotoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="lp-link-quiet"
              >
                View damage photo
              </a>
              {storageConfigured ? (
                <label className="flex items-center gap-1.5 text-sm text-[var(--ink-2)]">
                  <input type="checkbox" name="removeDamagePhoto" value="1" />
                  Remove photo on save
                </label>
              ) : null}
            </div>
          ) : null}
          {storageConfigured ? (
            <label className="block text-sm text-[var(--ink-2)]">
              Damage photo (optional)
              <input
                name="damagePhoto"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="mt-1 block w-full text-sm"
              />
            </label>
          ) : (
            <p className="text-sm text-[var(--ink-2)]">{photoDisabledMessage}</p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="sm">
              Save check-in
            </Button>
            {savedAt ? (
              <span className="lp-row-detail">Last saved {savedAt}</span>
            ) : null}
          </div>
        </UploadForm>
      ) : null}
    </PlainRow>
  );
}
