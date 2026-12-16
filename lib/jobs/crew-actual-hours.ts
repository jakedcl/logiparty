import { lineTotalFromQtyPrice } from "@/lib/commercial/money";
import type {
  AssignmentPhase,
  AssignmentRole,
  CommercialLineKind,
  RateCardLine,
  RateUnit,
} from "@/lib/db/schema";

export const ACTUAL_HOURS_MAX = 999.99;

export type CrewAssignmentHoursRow = {
  phase: AssignmentPhase;
  assignedRole: AssignmentRole;
  /** Drizzle numeric may arrive as string */
  actualHours: string | null;
};

export function parseActualHours(
  raw: FormDataEntryValue | null | undefined
): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(value)) {
    throw new Error("Actual hours must be a number with at most 2 decimal places");
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    throw new Error("Actual hours must be a valid number");
  }
  if (n < 0 || n > ACTUAL_HOURS_MAX) {
    throw new Error(`Actual hours must be between 0 and ${ACTUAL_HOURS_MAX}`);
  }
  return value;
}

export function actualHoursToNumber(raw: string | null | undefined): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return n;
}

export type ActualHoursPhaseRoleTotal = {
  phase: AssignmentPhase;
  assignedRole: AssignmentRole;
  totalHours: number;
};

export function aggregateActualHoursByPhaseRole(
  rows: CrewAssignmentHoursRow[]
): ActualHoursPhaseRoleTotal[] {
  const byKey = new Map<string, ActualHoursPhaseRoleTotal>();
  for (const row of rows) {
    const hours = actualHoursToNumber(row.actualHours);
    if (hours == null || hours <= 0) continue;
    const key = `${row.phase}\0${row.assignedRole}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.totalHours += hours;
    } else {
      byKey.set(key, {
        phase: row.phase,
        assignedRole: row.assignedRole,
        totalHours: hours,
      });
    }
  }
  return [...byKey.values()].sort((a, b) =>
    a.phase === b.phase
      ? a.assignedRole.localeCompare(b.assignedRole)
      : a.phase.localeCompare(b.phase)
  );
}

export function sumActualHours(rows: CrewAssignmentHoursRow[]): number {
  let total = 0;
  for (const row of rows) {
    const hours = actualHoursToNumber(row.actualHours);
    if (hours != null && hours > 0) total += hours;
  }
  return total;
}

export function laborActualHoursLineDescription(
  phase: AssignmentPhase,
  assignedRole: AssignmentRole
): string {
  return `Labor (actual) — ${phase} · ${assignedRole}`;
}

export function pickHourlyLaborRateCents(
  assignedRole: AssignmentRole,
  rateLines: Pick<
    RateCardLine,
    "kind" | "unit" | "laborRole" | "unitPriceCents" | "isActive"
  >[]
): number {
  const hourlyLabor = rateLines.filter(
    (l) => l.isActive && l.kind === "labor" && l.unit === "hour"
  );
  const roleNorm = assignedRole.toLowerCase();
  const roleMatch = hourlyLabor.find(
    (l) => l.laborRole && l.laborRole.toLowerCase() === roleNorm
  );
  if (roleMatch) return roleMatch.unitPriceCents;
  const generic = hourlyLabor.find((l) => !l.laborRole?.trim());
  if (generic) return generic.unitPriceCents;
  return hourlyLabor[0]?.unitPriceCents ?? 0;
}

export type LaborFromActualHoursLineDraft = {
  phase: AssignmentPhase;
  assignedRole: AssignmentRole;
  kind: CommercialLineKind;
  description: string;
  quantity: string;
  unit: RateUnit;
  unitPriceCents: number;
  lineTotalCents: number;
  taxable: boolean;
};

export function buildLaborInvoiceLinesFromActualHours(args: {
  assignments: CrewAssignmentHoursRow[];
  rateLines: Pick<
    RateCardLine,
    "kind" | "unit" | "laborRole" | "unitPriceCents" | "isActive"
  >[];
}): LaborFromActualHoursLineDraft[] {
  const groups = aggregateActualHoursByPhaseRole(args.assignments);
  return groups.map((group) => {
    const unitPriceCents = pickHourlyLaborRateCents(
      group.assignedRole,
      args.rateLines
    );
    const quantity = group.totalHours;
    const lineTotalCents = lineTotalFromQtyPrice(quantity, unitPriceCents);
    return {
      phase: group.phase,
      assignedRole: group.assignedRole,
      kind: "labor",
      description: laborActualHoursLineDescription(
        group.phase,
        group.assignedRole
      ),
      quantity: String(quantity),
      unit: "hour",
      unitPriceCents,
      lineTotalCents,
      taxable: true,
    };
  });
}

export type DuplicatedCrewAssignmentInsert = {
  id: string;
  jobId: string;
  orgId: string;
  userId: string;
  phase: AssignmentPhase;
  assignedRole: AssignmentRole;
  actualHours: null;
};

export function mapDuplicatedCrewAssignments(
  assignments: {
    id: string;
    jobId: string;
    orgId: string;
    userId: string;
    phase: AssignmentPhase;
    assignedRole: AssignmentRole;
    actualHours: string | null;
  }[],
  newJobId: string,
  orgId: string,
  newId: () => string
): DuplicatedCrewAssignmentInsert[] {
  return assignments.map((row) => ({
    id: newId(),
    jobId: newJobId,
    orgId,
    userId: row.userId,
    phase: row.phase,
    assignedRole: row.assignedRole,
    actualHours: null,
  }));
}