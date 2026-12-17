"use client";

import {
  deleteFleetVehicle,
  updateFleetVehicle,
} from "@/lib/actions/fleet";
import type { FleetVehicle } from "@/lib/db/schema";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";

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
      <p className="text-sm text-neutral-500 py-4">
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
            id: "name",
            header: "Name",
            headerClassName: "w-[10rem]",
            render: (vehicle) =>
              canEdit ? (
                <VehicleNameInput vehicle={vehicle} />
              ) : (
                <span className="font-medium">{vehicle.name}</span>
              ),
          },
          {
            id: "plate",
            header: "Plate",
            headerClassName: "w-[7rem]",
            cellClassName: "font-mono text-sm",
            render: (vehicle) =>
              canEdit ? (
                <VehiclePlateInput vehicle={vehicle} />
              ) : (
                vehicle.plate?.trim() || "—"
              ),
          },
          {
            id: "description",
            header: "Description",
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
            render: (vehicle) =>
              canEdit ? (
                <VehicleActiveInput vehicle={vehicle} />
              ) : (
                vehicle.isActive ? "Yes" : "No"
              ),
          },
          ...(canEdit
            ? [
                {
                  id: "actions",
                  header: "Actions",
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
          footer: vehicle.isActive ? (
            <span className="text-xs text-neutral-500">Active</span>
          ) : (
            <span className="text-xs text-neutral-400">Inactive</span>
          ),
        })}
      />
    </SurfaceCard>
  );
}

function fieldClassName() {
  return "w-full min-w-[6rem] border border-transparent hover:border-neutral-200 focus:border-neutral-300 rounded px-1.5 py-1 text-sm bg-transparent focus:bg-white";
}

function VehicleNameInput({ vehicle }: { vehicle: FleetVehicle }) {
  const formId = `fleet-${vehicle.id}`;
  return (
    <input
      form={formId}
      name="name"
      required
      defaultValue={vehicle.name}
      className={`${fieldClassName()} font-medium`}
    />
  );
}

function VehiclePlateInput({ vehicle }: { vehicle: FleetVehicle }) {
  const formId = `fleet-${vehicle.id}`;
  return (
    <input
      form={formId}
      name="plate"
      defaultValue={vehicle.plate ?? ""}
      placeholder="—"
      className={`${fieldClassName()} max-w-[7rem] font-mono`}
    />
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
        <button
          type="submit"
          className="text-sm text-neutral-700 hover:text-neutral-900 font-medium mr-3"
        >
          Save
        </button>
      </form>
      <form action={deleteFleetVehicle} className="inline">
        <input type="hidden" name="id" value={vehicle.id} />
        <button
          type="submit"
          className="text-sm text-red-600 hover:text-red-800"
        >
          Delete
        </button>
      </form>
    </div>
  );
}