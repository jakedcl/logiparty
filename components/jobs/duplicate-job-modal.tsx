"use client";

import { useId, useRef } from "react";
import { duplicateJob } from "@/lib/actions/jobs";
import { Button } from "@/components/ui/button";

type Props = {
  jobId: string;
  defaultLoadInStart: string;
  defaultLoadInEnd: string;
  defaultLoadOutStart: string;
  defaultLoadOutEnd: string;
};

export function DuplicateJobModal({
  jobId,
  defaultLoadInStart,
  defaultLoadInEnd,
  defaultLoadOutStart,
  defaultLoadOutEnd,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  function open() {
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  return (
    <>
      <Button type="button" variant="secondary" onClick={open}>
        Duplicate job
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className="fixed inset-0 z-50 m-0 h-full max-h-none w-full max-w-none border-0 bg-transparent p-4 open:flex open:items-center open:justify-center [&::backdrop]:bg-neutral-900/45"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div
          className="lp-surface lp-enter flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-y-auto p-6 sm:p-7"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <h2
              id={titleId}
              className="text-base font-semibold text-neutral-900"
            >
              Duplicate job
            </h2>
            <Button type="button" variant="ghost" onClick={close}>
              Close
            </Button>
          </div>

          <p className="mb-4 text-sm text-neutral-600">
            Creates a new draft with the same client, locations, inventory,
            fleet, and internal details. Crew people, documents, quotes, and
            invoices are not copied.
          </p>

          <form action={duplicateJob} className="space-y-3">
            <input type="hidden" name="sourceJobId" value={jobId} />
            {(
              [
                ["loadInStart", "Load-in start", defaultLoadInStart],
                ["loadInEnd", "Load-in end", defaultLoadInEnd],
                ["loadOutStart", "Load-out start", defaultLoadOutStart],
                ["loadOutEnd", "Load-out end", defaultLoadOutEnd],
              ] as const
            ).map(([name, label, defaultValue]) => (
              <label key={name} className="app-label">
                {label}
                <input
                  type="datetime-local"
                  name={name}
                  defaultValue={defaultValue}
                  required
                  className="app-input mt-1"
                />
              </label>
            ))}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button type="submit">Create duplicate</Button>
              <Button type="button" variant="ghost" onClick={close}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}