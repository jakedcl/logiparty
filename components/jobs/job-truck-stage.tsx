import Link from "next/link";
import { JobItemPhoto, jobItemDetail } from "@/components/jobs/job-item-photo";
import { JobPanel } from "@/components/jobs/job-panel";
import { JobQuantity } from "@/components/jobs/job-quantity";
import { SaveButton } from "@/components/ui/save-button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import type { JobDetailLine } from "@/lib/jobs/inventory-item-lookup";
import type { JobFleetAssignmentView } from "@/lib/actions/job-fleet";
import { updateQuantityLoaded } from "@/lib/actions/job-inventory";
import { countPieces, pieces } from "@/lib/jobs/stages";

/** Loading stage: how much of each item is on the truck. */
export function JobTruckStage({
  jobId,
  lines,
  vehicles,
  readOnly,
  crew = false,
}: {
  jobId: string;
  lines: JobDetailLine[];
  vehicles: JobFleetAssignmentView[];
  readOnly: boolean;
  /** On the crew's own page, where there is no Plan stage to link to. */
  crew?: boolean;
}) {
  const { assigned, loaded, toLoad } = countPieces(lines);
  const base = crew ? "/dashboard/my-jobs" : "/dashboard/jobs";
  const planHref = `/dashboard/jobs/${jobId}?stage=plan`;
  const truckNames = vehicles
    .map((v) =>
      v.vehiclePlate ? `${v.vehicleName} (${v.vehiclePlate})` : v.vehicleName
    )
    .join(" and ");

  return (
    <JobPanel
      id="job-loading"
      title={
        lines.length === 0
          ? "Nothing to load"
          : toLoad === 0
            ? `All ${pieces(assigned)} loaded`
            : `${loaded} of ${pieces(assigned)} loaded`
      }
      action={
        lines.length > 0 ? (
          <Link
            href={`${base}/${jobId}/pull-list`}
            className="lp-link-quiet"
          >
            Print pull list
          </Link>
        ) : null
      }
    >
      <p className="lp-job-note">
        {truckNames ? (
          `Going on ${truckNames}.`
        ) : (
          <>
            No truck assigned{crew ? " yet" : ""}.{" "}
            {crew ? null : <Link href={planHref}>Assign one in Plan</Link>}
          </>
        )}
      </p>
      {lines.length === 0 ? (
        <p className="lp-rows-empty">
          No items on this job yet.{" "}
          {crew ? null : <Link href={planHref}>Add items in Plan</Link>}
        </p>
      ) : (
        <PlainRows className="lp-rows-photo">
          {lines.map((line) => {
            const left = line.quantityAssigned - line.quantityLoaded;
            return (
              <PlainRow
                key={line.id}
                lead={<JobItemPhoto url={line.photoUrl} />}
                title={line.itemName}
                detail={jobItemDetail(line)}
                aside={
                  <>
                    <JobQuantity
                      jobId={jobId}
                      lineId={line.id}
                      itemName={line.itemName}
                      action={updateQuantityLoaded}
                      field="quantityLoaded"
                      label="Loaded"
                      value={line.quantityLoaded}
                      min={0}
                      max={line.quantityAssigned}
                      readOnly={readOnly}
                    >
                      {line.quantityLoaded} of {line.quantityAssigned}
                    </JobQuantity>
                    {left > 0 ? (
                      <span className="lp-row-detail">{left} to load</span>
                    ) : null}
                  </>
                }
                action={
                  readOnly ? undefined : left > 0 ? (
                    <form action={updateQuantityLoaded}>
                      <input type="hidden" name="id" value={line.id} />
                      <input type="hidden" name="jobId" value={jobId} />
                      <input
                        type="hidden"
                        name="quantityLoaded"
                        value={line.quantityAssigned}
                      />
                      <SaveButton
                        label={`Mark all ${line.quantityAssigned} ${line.itemName} loaded`}
                      >
                        Load all
                      </SaveButton>
                    </form>
                  ) : null
                }
              />
            );
          })}
        </PlainRows>
      )}
    </JobPanel>
  );
}
