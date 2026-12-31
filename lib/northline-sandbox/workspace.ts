import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { northlineSandboxWorkspace } from "@/lib/db/schema";
import { NORTHLINE_FIXTURE_REFERENCE } from "@/lib/northline-sandbox/fixture";
import {
  addCalendarDaysInNy,
  setNyDateKeyPreservingTime,
} from "@/lib/northline-sandbox/ny-day";
import { resolveSandboxWorkspaceId } from "@/lib/northline-sandbox/workspace-context";
import { isNorthlineSandboxFeaturesEnabled } from "@/lib/northline-sandbox/sandbox-mode";
import { DEFAULT_TIME_ZONE, dateKeyIn } from "@/lib/time/zone";

const PRIVATE_WORKSPACE_ID = "default";

export type SandboxWorkspaceSnapshot = {
  simulatedAt: Date;
  resetGeneration: number;
  nyDateKey: string;
  workspaceId: string;
};

async function ensureWorkspaceRow(workspaceId: string): Promise<void> {
  if (!db) throw new Error("DATABASE_URL is not configured");
  await db
    .insert(northlineSandboxWorkspace)
    .values({
      id: workspaceId,
      simulatedAt: NORTHLINE_FIXTURE_REFERENCE,
      resetGeneration: 1,
    })
    .onConflictDoNothing();
}

async function rowToSnapshot(
  workspaceId: string,
  row: typeof northlineSandboxWorkspace.$inferSelect
): Promise<SandboxWorkspaceSnapshot> {
  return {
    simulatedAt: row.simulatedAt,
    resetGeneration: row.resetGeneration,
    nyDateKey: dateKeyIn(row.simulatedAt, DEFAULT_TIME_ZONE),
    workspaceId,
  };
}

export async function getSandboxWorkspaceById(
  workspaceId: string
): Promise<SandboxWorkspaceSnapshot | null> {
  if (!db) return null;
  const [row] = await db
    .select()
    .from(northlineSandboxWorkspace)
    .where(eq(northlineSandboxWorkspace.id, workspaceId))
    .limit(1);
  if (!row) return null;
  return rowToSnapshot(workspaceId, row);
}

export async function getSandboxWorkspace(): Promise<SandboxWorkspaceSnapshot | null> {
  if (!isNorthlineSandboxFeaturesEnabled() || !db) return null;
  const workspaceId = await resolveSandboxWorkspaceId();
  if (!workspaceId) return null;
  await ensureWorkspaceRow(workspaceId);
  const [row] = await db
    .select()
    .from(northlineSandboxWorkspace)
    .where(eq(northlineSandboxWorkspace.id, workspaceId))
    .limit(1);
  if (!row) return null;
  return rowToSnapshot(workspaceId, row);
}

async function updateRowSimulatedAt(
  workspaceId: string,
  simulatedAt: Date
): Promise<SandboxWorkspaceSnapshot> {
  if (!db) throw new Error("DATABASE_URL is not configured");
  await ensureWorkspaceRow(workspaceId);
  const [row] = await db
    .update(northlineSandboxWorkspace)
    .set({ simulatedAt, updatedAt: new Date() })
    .where(eq(northlineSandboxWorkspace.id, workspaceId))
    .returning();
  if (!row) throw new Error("Sandbox workspace row missing");
  return rowToSnapshot(workspaceId, row);
}

export async function updateSandboxSimulatedAt(
  simulatedAt: Date
): Promise<SandboxWorkspaceSnapshot> {
  const workspaceId = await resolveSandboxWorkspaceId();
  if (!workspaceId) throw new Error("Sandbox workspace unavailable");
  return updateRowSimulatedAt(workspaceId, simulatedAt);
}

export async function shiftSandboxDay(
  deltaDays: number
): Promise<SandboxWorkspaceSnapshot> {
  const current = await getSandboxWorkspace();
  if (!current) throw new Error("Sandbox workspace unavailable");
  const next = addCalendarDaysInNy(current.simulatedAt, deltaDays);
  return updateRowSimulatedAt(current.workspaceId, next);
}

export async function setSandboxNyDateKey(
  dateKey: string
): Promise<SandboxWorkspaceSnapshot> {
  const current = await getSandboxWorkspace();
  if (!current) throw new Error("Sandbox workspace unavailable");
  const next = setNyDateKeyPreservingTime(current.simulatedAt, dateKey);
  return updateRowSimulatedAt(current.workspaceId, next);
}

export async function bumpSandboxResetGeneration(
  simulatedAt: Date
): Promise<SandboxWorkspaceSnapshot> {
  if (!db) throw new Error("DATABASE_URL is not configured");
  const workspaceId = (await resolveSandboxWorkspaceId()) ?? PRIVATE_WORKSPACE_ID;
  await ensureWorkspaceRow(workspaceId);
  const [current] = await db
    .select()
    .from(northlineSandboxWorkspace)
    .where(eq(northlineSandboxWorkspace.id, workspaceId))
    .limit(1);
  if (!current) throw new Error("Sandbox workspace row missing");
  const [row] = await db
    .update(northlineSandboxWorkspace)
    .set({
      simulatedAt,
      resetGeneration: current.resetGeneration + 1,
      updatedAt: new Date(),
    })
    .where(eq(northlineSandboxWorkspace.id, workspaceId))
    .returning();
  if (!row) throw new Error("Sandbox workspace row missing");
  return rowToSnapshot(workspaceId, row);
}