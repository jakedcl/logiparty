import { cache } from "react";
import { isNorthlineSandboxFeaturesEnabled } from "@/lib/northline-sandbox/sandbox-mode";
import { getSandboxWorkspace } from "@/lib/northline-sandbox/workspace";

/**
 * Wall clock for app business rules (locks, calendar "today", month fallback).
 * Real time when the Northline sandbox is not deployed.
 */
export const getEffectiveNow = cache(async (): Promise<Date> => {
  if (!isNorthlineSandboxFeaturesEnabled()) return new Date();
  const workspace = await getSandboxWorkspace();
  return workspace?.simulatedAt ?? new Date();
});