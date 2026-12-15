import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { northlineSandboxWorkspace } from "@/lib/db/schema";
import { isNorthlineSandboxDeployed } from "@/lib/northline-sandbox/enabled";
import { NORTHLINE_FIXTURE_REFERENCE } from "@/lib/northline-sandbox/fixture";
import {
  addCalendarDaysInNy,
  setNyDateKeyPreservingTime,
} from "@/lib/northline-sandbox/ny-day";
import { dateKeyIn } from "@/lib/time/zone";

const WORKSPACE_ID = "default";

export type SandboxWorkspaceSnapshot = {
  simulatedAt: Date;
  resetGeneration: number;
  nyDateKey: string;
};

async function ensureWorkspaceRow(): Promise<void> {
  if (!db) throw new Error("DATABASE_URL is not configured");
  await db
    .insert(northlineSandboxWorkspace)
    .values({
      id: WORKSPACE_ID,
      simulatedAt: NORTHLINE_FIXTURE_REFERENCE,
      resetGeneration: 1,
    })
    .onConflictDoNothing();
}

export async function getSandboxWorkspace(): Promise<SandboxWorkspaceSnapshot | null> {
  if (!isNorthlineSandboxDeployed() || !db) return null;
  await ensureWorkspaceRow();
  const [row] = await db
    .select()
    .from(northlineSandboxWorkspace)
    .where(eq(northlineSandboxWorkspace.id, WORKSPACE_ID))
    .limit(1);
  if (!row) return null;
  return {
    simulatedAt: row.simulatedAt,
    resetGeneration: row.resetGeneration,
    nyDateKey: dateKeyIn(row.simulatedAt),
  };
}

export async function updateSandboxSimulatedAt(
  simulatedAt: Date
): Promise<SandboxWorkspaceSnapshot> {
  if (!db) throw new Error("DATABASE_URL is not configured");
  await ensureWorkspaceRow();
  const [row] = await db
    .update(northlineSandboxWorkspace)
    .set({ simulatedAt, updatedAt: new Date() })
    .where(eq(northlineSandboxWorkspace.id, WORKSPACE_ID))
    .returning();
  if (!row) throw new Error("Sandbox workspace row missing");
  return {
    simulatedAt: row.simulatedAt,
    resetGeneration: row.resetGeneration,
    nyDateKey: dateKeyIn(row.simulatedAt),
  };
}

export async function shiftSandboxDay(deltaDays: number): Promise<SandboxWorkspaceSnapshot> {
  const current = await getSandboxWorkspace();
  if (!current) throw new Error("Sandbox workspace unavailable");
  const next = addCalendarDaysInNy(current.simulatedAt, deltaDays);
  return updateSandboxSimulatedAt(next);
}

export async function setSandboxNyDateKey(
  dateKey: string
): Promise<SandboxWorkspaceSnapshot> {
  const current = await getSandboxWorkspace();
  if (!current) throw new Error("Sandbox workspace unavailable");
  const next = setNyDateKeyPreservingTime(current.simulatedAt, dateKey);
  return updateSandboxSimulatedAt(next);
}

export async function bumpSandboxResetGeneration(
  simulatedAt: Date
): Promise<SandboxWorkspaceSnapshot> {
  if (!db) throw new Error("DATABASE_URL is not configured");
  await ensureWorkspaceRow();
  const [current] = await db
    .select()
    .from(northlineSandboxWorkspace)
    .where(eq(northlineSandboxWorkspace.id, WORKSPACE_ID))
    .limit(1);
  if (!current) throw new Error("Sandbox workspace row missing");
  const [row] = await db
    .update(northlineSandboxWorkspace)
    .set({
      simulatedAt,
      resetGeneration: current.resetGeneration + 1,
      updatedAt: new Date(),
    })
    .where(eq(northlineSandboxWorkspace.id, WORKSPACE_ID))
    .returning();
  if (!row) throw new Error("Sandbox workspace row missing");
  return {
    simulatedAt: row.simulatedAt,
    resetGeneration: row.resetGeneration,
    nyDateKey: dateKeyIn(row.simulatedAt),
  };
}