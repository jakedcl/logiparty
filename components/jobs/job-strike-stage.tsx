import Link from "next/link";
import { jobItemDetail } from "@/components/jobs/job-item-photo";
import { JobPanel } from "@/components/jobs/job-panel";
import { JobReturnRow } from "@/components/jobs/job-return-row";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { PlainRows } from "@/components/ui/plain-rows";
import type { JobDetailLine } from "@/lib/jobs/inventory-item-lookup";
import {
  checkInRemainingReturns,
  type JobReturnCheckinLineView,
} from "@/lib/actions/job-return-checkin";
import { formatJobDateTime } from "@/lib/format/date";
import { countPieces, pieces } from "@/lib/jobs/stages";

/** Returns stage: what came back, what is missing, what is damaged. */
export function JobStrikeStage({
  jobId,
  lines,
  returns,
  started,
  overdue,
  loadOutStart,
  timeZone,
  storageConfigured,
  photoDisabledMessage,
  readOnly = false,
  crew = false,
}: {
  jobId: string;
  lines: JobDetailLine[];
  returns: JobReturnCheckinLineView[];
  /** Load-out has begun, so returns can be checked in all at once. */
  started: boolean;
  overdue: boolean;
  loadOutStart: Date | null;
  timeZone: string;
  storageConfigured: boolean;
  photoDisabledMessage: string;
  /** Crew without the warehouse tag can look but not check in. */
  readOnly?: boolean;
  /** On the crew's own page. */
  crew?: boolean;
}) {
  const { out, loaded: loadedPieces } = countPieces(lines);
  const byId = new Map(lines.map((line) => [line.id, line]));
  const loaded = returns.filter((line) => line.quantityLoaded > 0);

  if (loaded.length === 0) {
    return (
      <JobPanel id="job-return-checkin" title="Nothing to check in">
        <p className="lp-rows-empty">
          Items show here once they are marked loaded.{" "}
          {crew ? (
            <Link href={`/dashboard/my-jobs/${jobId}?stage=load`}>
              Go to Loading
            </Link>
          ) : (
            <Link href={`/dashboard/jobs/${jobId}?stage=truck`}>
              Go to On the truck
            </Link>
          )}
        </p>
      </JobPanel>
    );
  }

  return (
    <JobPanel
      id="job-return-checkin"
      title={
        out > 0
          ? `${loaded.reduce((n, l) => n + l.quantityReturned, 0)} of ${pieces(loadedPieces)} back`
          : "Everything is checked in"
      }
    >
      {!started && loadOutStart ? (
        <p className="lp-job-note">
          Load-out starts {formatJobDateTime(loadOutStart, timeZone)}.
        </p>
      ) : null}
      <PlainRows className="lp-rows-photo">
        {loaded.map((line) => {
          const item = byId.get(line.id);
          return (
            <JobReturnRow
              key={line.id}
              jobId={jobId}
              line={line}
              photoUrl={item?.photoUrl ?? null}
              detail={item ? jobItemDetail(item) : (line.itemSku ?? "")}
              savedAt={
                line.returnCheckedInAt
                  ? formatJobDateTime(line.returnCheckedInAt, timeZone)
                  : null
              }
              overdue={overdue}
              storageConfigured={storageConfigured}
              photoDisabledMessage={photoDisabledMessage}
              readOnly={readOnly}
            />
          );
        })}
      </PlainRows>
      {started && out > 0 && !readOnly ? (
        <form action={checkInRemainingReturns} className="lp-job-footer">
          <input type="hidden" name="jobId" value={jobId} />
          <p className="lp-row-detail">
            Enter anything missing or damaged first.
          </p>
          <ConfirmSubmitButton
            variant="default"
            message={`Mark the other ${pieces(out)} as returned in good condition?`}
          >
            Check in the other {out}
          </ConfirmSubmitButton>
        </form>
      ) : null}
    </JobPanel>
  );
}
