"use client";

import {
  deleteFleetVehicle,
  updateFleetVehicle,
} from "@/lib/actions/fleet";
import type { FleetVehicle } from "@/lib/db/schema";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";

export function FleetVehiclesTable({
  vehicles,
  canEdit = false,
}: {
  vehicles: FleetVehicle[];
  /** Managers / OrgAdmin — inline Save/Delete. Viewers see read-only rows. */
  canEdit?: boolean;
}) {
  if (vehicles.length === 0) {
    return (
      <p className="app-empty">
        {canEdit
          ? "No fleet vehicles yet. Use + Add vehicle above when you need one."
          : "No fleet vehicles yet."}
      </p>
    );
  }

  return (
    <SurfaceCard>
      <DataTable
        columns={[
          {
            id: "vehicle",
            header: "Vehicle",
            render: (vehicle) =>
              canEdit ? (
                <VehicleNamePlateInputs vehicle={vehicle} />
              ) : (
                <TwoLineCell
                  primary={vehicle.name}
                  secondary={
                    <span className="font-mono">
                      {vehicle.plate?.trim() || "No plate"}
                    </span>
                  }
                />
              ),
          },
          {
            id: "description",
            header: "Description",
            cellClassName: "app-table-meta",
            render: (vehicle) =>
              canEdit ? (
                <VehicleDescriptionInput vehicle={vehicle} />
              ) : (
                vehicle.description?.trim() || "—"
              ),
          },
          {
            id: "active",
            header: "Active",
            headerClassName: "w-[4.5rem]",
            align: "center",
            cellClassName: "app-table-meta",
            render: (vehicle) =>
              canEdit ? (
                <VehicleActiveInput vehicle={vehicle} />
              ) : vehicle.isActive ? (
                "Yes"
              ) : (
                "No"
              ),
          },
          ...(canEdit
            ? [
                {
                  id: "actions",
                  header: "",
                  headerClassName: "w-[7.5rem]",
                  align: "right" as const,
                  render: (vehicle: FleetVehicle) => (
                    <VehicleActions vehicle={vehicle} />
                  ),
                },
              ]
            : []),
        ]}
        rows={vehicles}
        getRowKey={(vehicle) => vehicle.id}
        mobileCard={(vehicle) => ({
          title: vehicle.name,
          subtitle: vehicle.plate?.trim() || "No plate",
          footer: (
            <span className="app-table-meta">
              {vehicle.isActive ? "Active" : "Inactive"}
              {vehicle.description?.trim()
                ? ` · ${vehicle.description.trim()}`
                : ""}
            </span>
          ),
        })}
      />
    </SurfaceCard>
  );
}

function fieldClassName() {
  return "w-full min-w-[6rem] rounded border border-transparent bg-transparent px-1.5 py-1 text-sm hover:border-[var(--line)] focus:border-[var(--line-strong)] focus:bg-white";
}

function VehicleNamePlateInputs({ vehicle }: { vehicle: FleetVehicle }) {
  const formId = `fleet-${vehicle.id}`;
  return (
    <div className="min-w-0 space-y-0.5">
      <input
        form={formId}
        name="name"
        required
        defaultValue={vehicle.name}
        className={`${fieldClassName()} font-medium text-[var(--ink)]`}
      />
      <input
        form={formId}
        name="plate"
        defaultValue={vehicle.plate ?? ""}
        placeholder="No plate"
        className={`${fieldClassName()} font-mono text-xs text-[var(--ink-3)]`}
      />
    </div>
  );
}

function VehicleDescriptionInput({ vehicle }: { vehicle: FleetVehicle }) {
  const formId = `fleet-${vehicle.id}`;
  return (
    <input
      form={formId}
      name="description"
      defaultValue={vehicle.description ?? ""}
      placeholder="—"
      className={fieldClassName()}
    />
  );
}

function VehicleActiveInput({ vehicle }: { vehicle: FleetVehicle }) {
  const formId = `fleet-${vehicle.id}`;
  return (
    <input
      form={formId}
      type="checkbox"
      name="isActive"
      defaultChecked={vehicle.isActive}
      className="rounded"
      aria-label="Active"
    />
  );
}

function VehicleActions({ vehicle }: { vehicle: FleetVehicle }) {
  const formId = `fleet-${vehicle.id}`;
  return (
    <div className="whitespace-nowrap">
      <form id={formId} action={updateFleetVehicle} className="inline">
        <input type="hidden" name="id" value={vehicle.id} />
        <button type="submit" className="lp-link-quiet mr-3">
          Save
        </button>
      </form>
      <form action={deleteFleetVehicle} className="inline">
        <input type="hidden" name="id" value={vehicle.id} />
        <button
          type="submit"
          className="text-sm font-medium text-[var(--danger,#b42318)] hover:underline"
        >
          Delete
        </button>
      </form>
    </div>
  );
}
