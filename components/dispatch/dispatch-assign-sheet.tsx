"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  loadDispatchAssignSheet,
  type DispatchAssignSheetData,
} from "@/lib/actions/dispatch";
import {
  addJobAssignment,
  deleteJobAssignment,
} from "@/lib/actions/job-crew";
import {
  assignFleetToJob,
  unassignFleetFromJob,
} from "@/lib/actions/job-fleet";
import {
  assignmentPhaseLabel,
  assignmentRoleLabel,
} from "@/lib/format/assignment";
import type { DispatchEventKind } from "@/lib/jobs/dispatch";
import { dispatchDefaultCrewPhase } from "@/lib/jobs/dispatch";

const CREW_PHASES = ["LoadIn", "LoadOut"] as const;
const CREW_ROLES = ["Driver", "Laborer", "Lead"] as const;

type Props = {
  jobId: string;
  jobName: string;
  runKind: DispatchEventKind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function errorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return "Could not save that assignment.";
}

export function DispatchAssignSheet({
  jobId,
  jobName,
  runKind,
  open,
  onOpenChange,
}: Props) {
  const router = useRouter();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<DispatchAssignSheetData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const defaultPhase = dispatchDefaultCrewPhase(runKind);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setData(null);
    setLoadError(null);
    setActionError(null);
    loadDispatchAssignSheet(jobId)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [open, jobId]);

  async function refreshSheet() {
    const next = await loadDispatchAssignSheet(jobId);
    setData(next);
    router.refresh();
  }

  async function runAction(work: () => Promise<void>) {
    setPending(true);
    setActionError(null);
    try {
      await work();
      await refreshSheet();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (!open) return null;

  const body = (
    <div className="space-y-5">
      <p className="app-table-meta">
        Optional. Same truck and crew rules as the job page.
      </p>
      <p>
        <Link
          href={`/dashboard/jobs/${jobId}`}
          className="lp-link-quiet text-[13px]"
        >
          Open full job
        </Link>
      </p>

      {loadError ? (
        <p className="text-sm text-[var(--ink)]" role="alert">
          {loadError}
        </p>
      ) : null}

      {!data && !loadError ? (
        <p className="app-table-meta">Loading assignments…</p>
      ) : null}

      {data ? (
        <>
          <section className="space-y-2">
            <h3 className="app-section-label">Truck</h3>
            {data.fleetAssignments.length === 0 ? (
              <p className="app-table-meta">No truck assigned yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {data.fleetAssignments.map((row) => (
                  <li
                    key={row.fleetVehicleId}
                    className="flex items-center justify-between gap-2 text-[13px] text-[var(--ink)]"
                  >
                    <span className="min-w-0 truncate">
                      {row.vehicleName}
                      {row.vehiclePlate ? (
                        <span className="app-table-meta">
                          {" "}
                          · {row.vehiclePlate}
                        </span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      className="lp-link-quiet shrink-0"
                      disabled={pending}
                      onClick={() =>
                        runAction(async () => {
                          const fd = new FormData();
                          fd.set("jobId", jobId);
                          fd.set("fleetVehicleId", row.fleetVehicleId);
                          await unassignFleetFromJob(fd);
                        })
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {data.assignableFleet.length === 0 ? (
              <p className="app-table-meta">
                No more active vehicles to assign.
              </p>
            ) : (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fd = new FormData(form);
                  const vehicleId = String(fd.get("fleetVehicleId") ?? "");
                  if (!vehicleId) return;
                  void runAction(async () => {
                    await assignFleetToJob(fd);
                    form.reset();
                  });
                }}
              >
                <input type="hidden" name="jobId" value={jobId} />
                <label className="app-label">
                  Vehicle
                  <select
                    name="fleetVehicleId"
                    required
                    className="app-input mt-1"
                    defaultValue=""
                    disabled={pending}
                  >
                    <option value="">Select…</option>
                    {data.assignableFleet.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                        {v.plate ? ` (${v.plate})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <Button type="submit" size="sm" disabled={pending}>
                  Assign vehicle
                </Button>
              </form>
            )}
          </section>

          <section className="space-y-2">
            <h3 className="app-section-label">Crew</h3>
            {data.crewAssignments.length === 0 ? (
              <p className="app-table-meta">No crew assigned yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {data.crewAssignments.map((row) => (
                  <li
                    key={row.id}
                    className="flex items-start justify-between gap-2 text-[13px] text-[var(--ink)]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{row.userLabel}</span>
                      <span className="app-table-meta">
                        {assignmentPhaseLabel(row.phase)} ·{" "}
                        {assignmentRoleLabel(row.assignedRole)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="lp-link-quiet shrink-0"
                      disabled={pending}
                      onClick={() =>
                        runAction(async () => {
                          const fd = new FormData();
                          fd.set("id", row.id);
                          fd.set("jobId", jobId);
                          await deleteJobAssignment(fd);
                        })
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {data.crewCandidates.length === 0 ? (
              <p className="app-table-meta">
                No staff available. People on approved time off are hidden.
              </p>
            ) : (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fd = new FormData(form);
                  if (!String(fd.get("userId") ?? "")) return;
                  void runAction(async () => {
                    await addJobAssignment(fd);
                    form.reset();
                  });
                }}
              >
                <input type="hidden" name="jobId" value={jobId} />
                <label className="app-label">
                  Person
                  <select
                    name="userId"
                    required
                    className="app-input mt-1"
                    defaultValue=""
                    disabled={pending}
                  >
                    <option value="">Select…</option>
                    {data.crewCandidates.map((c) => (
                      <option key={c.userId} value={c.userId}>
                        {c.label}
                        {c.tags.length > 0 ? ` · ${c.tags.join(", ")}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="app-label">
                    Phase
                    <select
                      name="phase"
                      required
                      className="app-input mt-1"
                      defaultValue={defaultPhase}
                      disabled={pending}
                    >
                      {CREW_PHASES.map((p) => (
                        <option key={p} value={p}>
                          {assignmentPhaseLabel(p)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="app-label">
                    Role
                    <select
                      name="assignedRole"
                      required
                      className="app-input mt-1"
                      defaultValue="Laborer"
                      disabled={pending}
                    >
                      {CREW_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Button type="submit" size="sm" disabled={pending}>
                  Assign crew
                </Button>
              </form>
            )}
          </section>
        </>
      ) : null}

      {actionError ? (
        <p className="text-sm text-[var(--ink)]" role="alert">
          {actionError}
        </p>
      ) : null}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70]" role="presentation">
      <button
        type="button"
        className="absolute inset-0 bg-[#101828]/55"
        aria-label="Close panel"
        onClick={() => onOpenChange(false)}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="absolute inset-x-0 bottom-0 flex max-h-[min(90dvh,40rem)] flex-col overflow-hidden rounded-t-xl border border-[var(--line)] bg-[var(--surface)] pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-lg)] outline-none md:inset-y-0 md:left-auto md:right-0 md:h-full md:max-h-none md:w-[24rem] md:rounded-none md:rounded-l-xl md:border-y-0 md:border-r-0 md:pb-0"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="truncate text-sm font-semibold text-[var(--ink)]"
            >
              Assign · {data?.jobName ?? jobName}
            </h2>
            {data ? (
              <p className="app-table-meta mt-0.5 truncate">{data.clientName}</p>
            ) : null}
          </div>
          <button
            type="button"
            className="rounded-md p-1.5 text-[var(--ink-3)] hover:bg-[var(--hover)]"
            onClick={() => onOpenChange(false)}
            aria-label="Close"
          >
            <X className="h-5 w-5" strokeWidth={1.6} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3">{body}</div>
      </div>
    </div>
  );
}
