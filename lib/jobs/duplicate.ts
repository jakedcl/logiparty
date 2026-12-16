import type {
  Job,
  JobFleetAssignment,
  JobInventoryLine,
  JobLocation,
} from "@/lib/db/schema";
import { pickJobDuplicateRequirementFields } from "@/lib/jobs/requirements";

export type DuplicateLoadWindows = {
  loadInStart: Date | null;
  loadInEnd: Date | null;
  loadOutStart: Date | null;
  loadOutEnd: Date | null;
};

export type JobDuplicateCoreFields = Pick<
  Job,
  | "clientCompanyId"
  | "clientPocName"
  | "clientPocPhone"
  | "notes"
  | "jobLeadUserId"
>;

/** Fields copied onto a new draft job from the source (excluding identity, status, quotes, dates). */
export function pickJobDuplicateCoreFields(source: Job): JobDuplicateCoreFields {
  return {
    clientCompanyId: source.clientCompanyId,
    clientPocName: source.clientPocName,
    clientPocPhone: source.clientPocPhone,
    notes: source.notes,
    jobLeadUserId: source.jobLeadUserId,
  };
}

export function duplicatedJobName(sourceName: string): string {
  const trimmed = sourceName.trim();
  if (!trimmed) return "Copy";
  return `${trimmed} (copy)`;
}

export function buildDuplicatedJobInsert(params: {
  source: Job;
  newJobId: string;
  orgId: string;
  createdBy: string;
  windows: DuplicateLoadWindows;
}) {
  const { source, newJobId, orgId, createdBy, windows } = params;
  const core = pickJobDuplicateCoreFields(source);
  const requirements = pickJobDuplicateRequirementFields(source);
  return {
    id: newJobId,
    orgId,
    createdBy,
    ...core,
    ...requirements,
    coiReceived: false,
    name: duplicatedJobName(source.name),
    status: "draft" as const,
    jobStart: null,
    jobEnd: null,
    loadInStart: windows.loadInStart,
    loadInEnd: windows.loadInEnd,
    loadOutStart: windows.loadOutStart,
    loadOutEnd: windows.loadOutEnd,
    quoteId: null,
    quoteVersion: null,
    updatedAt: new Date(),
  };
}

export function mapDuplicatedInventoryLines(
  lines: JobInventoryLine[],
  newJobId: string,
  orgId: string,
  newLineId: (index: number) => string
) {
  return lines.map((line, index) => ({
    id: newLineId(index),
    jobId: newJobId,
    orgId,
    itemType: line.itemType,
    clientItemId: line.clientItemId,
    orgItemId: line.orgItemId,
    quantityAssigned: line.quantityAssigned,
    quantityLoaded: 0,
    quantityReturned: 0,
    quantityMissing: 0,
    quantityDamaged: 0,
    returnNotes: null,
    damagePhotoStorageKey: null,
    returnCheckedInAt: null,
  }));
}

export function mapDuplicatedLocations(
  locations: JobLocation[],
  newJobId: string,
  orgId: string,
  newLocationId: (index: number) => string
) {
  return locations.map((loc, index) => ({
    id: newLocationId(index),
    jobId: newJobId,
    orgId,
    label: loc.label,
    address: loc.address,
    sortOrder: loc.sortOrder,
  }));
}

export function mapDuplicatedFleetAssignments(
  assignments: JobFleetAssignment[],
  newJobId: string,
  orgId: string
) {
  return assignments.map((row) => ({
    jobId: newJobId,
    orgId,
    fleetVehicleId: row.fleetVehicleId,
  }));
}