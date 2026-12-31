import { JobPanel } from "@/components/jobs/job-panel";
import { Button } from "@/components/ui/button";
import { PlainRow, PlainRows } from "@/components/ui/plain-rows";
import type { JobFleetAssignmentView } from "@/lib/actions/job-fleet";
import type { MyJobDetail } from "@/lib/actions/my-jobs";
import {
  assignmentPhaseLabel,
  assignmentRoleLabel,
} from "@/lib/format/assignment";
import { formatShortWhen } from "@/lib/format/date";
import type { JobLocation } from "@/lib/db/schema";

function mapsHref(address: string): string {
  return `https://maps.google.com/?q=${encodeURIComponent(address)}`;
}

function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function windowText(
  start: Date | null,
  end: Date | null,
  timeZone: string
): string {
  if (!start && !end) return "No time yet";
  if (!start) return `By ${formatShortWhen(end, timeZone)}`;
  const from = formatShortWhen(start, timeZone);
  return end ? `${from} to ${formatShortWhen(end, timeZone)}` : from;
}

/** What someone needs to turn up: when, where, who to call. */
export function CrewJobDetails({
  job,
  locations,
  vehicles,
  timeZone,
}: {
  job: MyJobDetail["job"];
  locations: JobLocation[];
  vehicles: JobFleetAssignmentView[];
  timeZone: string;
}) {
  const roles = (phase: string) =>
    job.myAssignmentRows
      .filter((row) => row.phase === phase)
      .map((row) => assignmentRoleLabel(row.assignedRole))
      .join(" and ");
  const windows = [
    { phase: "LoadIn", start: job.loadInStart, end: job.loadInEnd },
    { phase: "LoadOut", start: job.loadOutStart, end: job.loadOutEnd },
  ];
  const venue = [
    job.boothOrRoom ? `Booth or room: ${job.boothOrRoom}` : "",
    job.venueLogisticsNotes ?? "",
  ].filter(Boolean);

  return (
    <>
      <JobPanel id="job-when" title="When">
        <PlainRows>
          {windows.map(({ phase, start, end }) => (
            <PlainRow
              key={phase}
              title={assignmentPhaseLabel(phase)}
              detail={windowText(start, end, timeZone)}
              aside={
                roles(phase) ? (
                  <>
                    <span className="lp-row-aside-main">Your shift</span>
                    <span className="lp-row-detail">{roles(phase)}</span>
                  </>
                ) : null
              }
            />
          ))}
          {job.jobStart || job.jobEnd ? (
            <PlainRow
              title="Event"
              detail={windowText(job.jobStart, job.jobEnd, timeZone)}
            />
          ) : null}
        </PlainRows>
      </JobPanel>

      <JobPanel id="job-where" title="Where">
        {locations.length === 0 ? (
          <p className="lp-rows-empty">No address on this job yet.</p>
        ) : (
          <PlainRows>
            {locations.map((loc) => (
              <PlainRow
                key={loc.id}
                title={loc.label}
                detail={loc.address}
                action={
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={mapsHref(loc.address)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Directions to ${loc.label}`}
                    >
                      Directions
                    </a>
                  </Button>
                }
              />
            ))}
          </PlainRows>
        )}
        {venue.length > 0 ? (
          <p className="lp-job-note whitespace-pre-wrap">{venue.join("\n")}</p>
        ) : null}
      </JobPanel>

      {job.clientPocName || job.clientPocPhone || vehicles.length > 0 ? (
        <JobPanel id="job-contact" title="Contact and truck">
          <PlainRows>
            {job.clientPocName || job.clientPocPhone ? (
              <PlainRow
                title={job.clientPocName || "On-site contact"}
                detail={
                  job.clientPocName
                    ? ["On-site contact", job.clientPocPhone]
                        .filter(Boolean)
                        .join(", ")
                    : job.clientPocPhone
                }
                action={
                  job.clientPocPhone ? (
                    <Button asChild variant="outline" size="sm">
                      <a
                        href={telHref(job.clientPocPhone)}
                        aria-label={`Call ${job.clientPocName || "on-site contact"}`}
                      >
                        Call
                      </a>
                    </Button>
                  ) : undefined
                }
              />
            ) : null}
            {vehicles.map((v) => (
              <PlainRow
                key={v.fleetVehicleId}
                title={v.vehicleName}
                detail={v.vehiclePlate ? `Truck, ${v.vehiclePlate}` : "Truck"}
              />
            ))}
          </PlainRows>
        </JobPanel>
      ) : null}
    </>
  );
}
