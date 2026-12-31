import Link from "next/link";
import { Button } from "@/components/ui/button";
import { UploadForm } from "@/components/ui/upload-form";
import {
  addMissingDamagedToDraftInvoice,
  saveJobInventoryReturnCheckin,
  type JobReturnCheckinLineView,
} from "@/lib/actions/job-return-checkin";

export function JobReturnCheckin({
  jobId,
  timeZone,
  lines,
  storageConfigured,
  photoDisabledMessage,
}: {
  jobId: string;
  timeZone: string;
  lines: JobReturnCheckinLineView[];
  storageConfigured: boolean;
  photoDisabledMessage: string;
}) {
  const loadedLines = lines.filter((l) => l.quantityLoaded > 0);
  const hasClaims = loadedLines.some(
    (l) => l.quantityMissing > 0 || l.quantityDamaged > 0
  );

  if (loadedLines.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        Record loaded quantities on inventory lines before strike return check-in.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-600">
        Record how many units returned, are missing, or were damaged. Counts cannot
        exceed loaded. Partial saves are allowed until returned + missing + damaged
        equals loaded.
      </p>

      <div className="space-y-6">
        {loadedLines.map((line) => {
          const accounted =
            line.quantityReturned + line.quantityMissing + line.quantityDamaged;
          const isFull = accounted === line.quantityLoaded;
          return (
            <div
              key={line.id}
              className="border border-neutral-200 rounded-lg p-3 space-y-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-neutral-900 truncate">
                    {line.itemSku ? (
                      <span className="font-mono text-xs text-neutral-500 mr-2">
                        {line.itemSku}
                      </span>
                    ) : null}
                    {line.itemName}
                  </p>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    {line.quantityLoaded} loaded
                    {line.returnCheckedInAt ? (
                      <>
                        {" · "}
                        Last saved{" "}
                        {line.returnCheckedInAt.toLocaleString("en-US", {
                          timeZone,
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </>
                    ) : null}
                    {isFull ? (
                      <span className="text-green-700"> · Reconciled</span>
                    ) : accounted > 0 ? (
                      <span className="text-amber-700">
                        {" "}
                        · {line.quantityLoaded - accounted} still unaccounted
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>

              <UploadForm
                action={saveJobInventoryReturnCheckin}
                className="space-y-3"
              >
                <input type="hidden" name="jobId" value={jobId} />
                <input type="hidden" name="lineId" value={line.id} />
                <div className="flex flex-wrap gap-3">
                  <label className="text-xs text-neutral-600">
                    Returned
                    <input
                      name="quantityReturned"
                      type="number"
                      min={0}
                      max={line.quantityLoaded}
                      required
                      defaultValue={line.quantityReturned}
                      className="mt-1 block w-20 border border-neutral-200 rounded px-2 py-1.5 text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs text-neutral-600">
                    Missing
                    <input
                      name="quantityMissing"
                      type="number"
                      min={0}
                      max={line.quantityLoaded}
                      required
                      defaultValue={line.quantityMissing}
                      className="mt-1 block w-20 border border-neutral-200 rounded px-2 py-1.5 text-sm tabular-nums"
                    />
                  </label>
                  <label className="text-xs text-neutral-600">
                    Damaged
                    <input
                      name="quantityDamaged"
                      type="number"
                      min={0}
                      max={line.quantityLoaded}
                      required
                      defaultValue={line.quantityDamaged}
                      className="mt-1 block w-20 border border-neutral-200 rounded px-2 py-1.5 text-sm tabular-nums"
                    />
                  </label>
                </div>
                <label className="block text-xs text-neutral-600">
                  Note (optional)
                  <textarea
                    name="returnNotes"
                    rows={2}
                    defaultValue={line.returnNotes ?? ""}
                    className="mt-1 w-full border border-neutral-200 rounded px-2 py-1.5 text-sm"
                    placeholder="Condition notes, claim context…"
                  />
                </label>
                {line.damagePhotoUrl ? (
                  <div className="flex flex-wrap items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element -- signed R2 URLs or static demo seed photos */}
                    <img
                      src={line.damagePhotoUrl}
                      alt="Damage photo"
                      className="h-16 w-16 rounded border border-[var(--line)] object-cover"
                    />
                    <Link
                      href={line.damagePhotoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm lp-link-quiet"
                    >
                      View current photo
                    </Link>
                    {storageConfigured ? (
                      <label className="text-xs text-neutral-600 flex items-center gap-1.5">
                        <input type="checkbox" name="removeDamagePhoto" value="1" />
                        Remove photo on save
                      </label>
                    ) : null}
                  </div>
                ) : null}
                {storageConfigured ? (
                  <div className="space-y-2">
                    <label className="block text-xs text-neutral-600">
                      Damage photo (optional)
                      <input
                        name="damagePhoto"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        className="mt-1 block w-full text-sm"
                      />
                    </label>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-500">{photoDisabledMessage}</p>
                )}
                <Button type="submit" variant="outline" size="sm">
                  Save return check-in
                </Button>
              </UploadForm>
            </div>
          );
        })}
      </div>

      {hasClaims ? (
        <form action={addMissingDamagedToDraftInvoice}>
          <input type="hidden" name="jobId" value={jobId} />
          <Button type="submit" size="sm">
            Add missing/damaged to draft invoice
          </Button>
        </form>
      ) : (
        <p className="text-xs text-neutral-500">
          Enter missing or damaged counts and save to enable adding claim lines to a
          draft invoice.
        </p>
      )}
    </div>
  );
}