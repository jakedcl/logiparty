import type { FleetVehicle } from "@/lib/db/schema";

export type VehicleHold = { fleetVehicleId: string; jobName: string };

/** A vehicle in the assign picker. `busyOn` names the job that has it. */
export type AssignableVehicle = Pick<FleetVehicle, "id" | "name" | "plate"> & {
  busyOn: string | null;
};

/** Free vehicles first, then the ones another job has. Order is kept within each. */
export function assignableVehicles(
  vehicles: readonly Pick<FleetVehicle, "id" | "name" | "plate">[],
  holds: readonly VehicleHold[]
): AssignableVehicle[] {
  const jobByVehicle = new Map<string, string>();
  for (const hold of holds) {
    if (!jobByVehicle.has(hold.fleetVehicleId)) {
      jobByVehicle.set(hold.fleetVehicleId, hold.jobName);
    }
  }
  const options = vehicles.map(({ id, name, plate }) => ({
    id,
    name,
    plate,
    busyOn: jobByVehicle.get(id) ?? null,
  }));
  return [
    ...options.filter((v) => !v.busyOn),
    ...options.filter((v) => v.busyOn),
  ];
}
