"use server";

import type { Job, JobLocation } from "@/lib/db/schema";
import { getJobRunSheet } from "@/lib/actions/job-run-sheet";
import {
  buildPullListSections,
  type PullListSections,
} from "@/lib/jobs/pull-list";

export type JobPullList = {
  job: Job;
  clientCompanyName: string;
  venueLabel: string | null;
  sections: PullListSections;
};

function venueFromLocations(locations: JobLocation[]): string | null {
  if (locations.length === 0) return null;
  const primary = locations[0]!;
  if (primary.address) {
    return `${primary.label} — ${primary.address}`;
  }
  return primary.label;
}

export async function getJobPullList(
  orgId: string,
  jobId: string
): Promise<JobPullList | null> {
  const sheet = await getJobRunSheet(orgId, jobId);
  if (!sheet) return null;

  const sections = buildPullListSections(
    sheet.inventory.map((line) => ({
      id: line.id,
      itemType: line.itemType,
      itemName: line.itemName,
      itemSku: line.itemSku,
      warehouseLocation: line.warehouseLocation ?? null,
      quantityAssigned: line.quantityAssigned,
    }))
  );

  return {
    job: sheet.job,
    clientCompanyName: sheet.clientCompanyName,
    venueLabel: venueFromLocations(sheet.locations),
    sections,
  };
}