import { cache } from "react";
import { isNorthlineSandboxDeployed } from "@/lib/northline-sandbox/enabled";
import { getSandboxWorkspace } from "@/lib/northline-sandbox/workspace";

/**
 * Wall clock for app business rules (locks, calendar "today", month fallback).
 * Real time when the Northline sandbox is not deployed.
 */
export const getEffectiveNow = cache(async (): Promise<Date> => {
  if (!isNorthlineSandboxDeployed()) return new Date();
  const workspace = await getSandboxWorkspace();
  return workspace?.simulatedAt ?? new Date();
});