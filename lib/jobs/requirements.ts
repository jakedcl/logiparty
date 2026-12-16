import {
  JOB_DELIVERY_TYPES,
  type Job,
  type JobDeliveryType,
} from "@/lib/db/schema";

export { JOB_DELIVERY_TYPES, type JobDeliveryType };

const DELIVERY_LABELS: Record<JobDeliveryType, string> = {
  venue: "Direct to venue",
  advance_warehouse: "Advance warehouse",
  marshaling_yard: "Marshaling yard",
};

export function isJobDeliveryType(value: string): value is JobDeliveryType {
  return (JOB_DELIVERY_TYPES as readonly string[]).includes(value);
}

export function jobDeliveryTypeLabel(
  value: JobDeliveryType | null | undefined
): string | null {
  if (!value) return null;
  return DELIVERY_LABELS[value] ?? value;
}

export function parseOptionalJobDeliveryType(
  raw: FormDataEntryValue | null
): JobDeliveryType | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (!isJobDeliveryType(value)) {
    throw new Error("Invalid delivery type");
  }
  return value;
}

export function parseCheckbox(raw: FormDataEntryValue | null): boolean {
  const value = String(raw ?? "").trim().toLowerCase();
  return value === "on" || value === "true" || value === "1";
}

export type JobRequirementsFields = Pick<
  Job,
  | "coiRequired"
  | "coiReceived"
  | "deliveryType"
  | "boothOrRoom"
  | "venueLogisticsNotes"
>;

export function jobRequirementsFromForm(formData: FormData): JobRequirementsFields {
  const boothOrRoom =
    (formData.get("boothOrRoom") as string | null)?.trim() || null;
  const venueLogisticsNotes =
    (formData.get("venueLogisticsNotes") as string | null)?.trim() || null;

  return {
    coiRequired: parseCheckbox(formData.get("coiRequired")),
    coiReceived: parseCheckbox(formData.get("coiReceived")),
    deliveryType: parseOptionalJobDeliveryType(formData.get("deliveryType")),
    boothOrRoom,
    venueLogisticsNotes,
  };
}

/** Requirement fields copied when duplicating a job (COI received resets separately). */
export type JobDuplicateRequirementFields = Pick<
  Job,
  "coiRequired" | "deliveryType" | "boothOrRoom" | "venueLogisticsNotes"
>;

export function pickJobDuplicateRequirementFields(
  source: Job
): JobDuplicateRequirementFields {
  return {
    coiRequired: source.coiRequired,
    deliveryType: source.deliveryType,
    boothOrRoom: source.boothOrRoom,
    venueLogisticsNotes: source.venueLogisticsNotes,
  };
}