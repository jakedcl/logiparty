import type { AssignableVehicle } from "@/lib/jobs/vehicle-options";

/** Options for a vehicle select. A booked vehicle shows its job and can't be picked. */
export function VehicleOptions({ vehicles }: { vehicles: AssignableVehicle[] }) {
  return (
    <>
      <option value="">Select…</option>
      {vehicles.map((v) => (
        <option key={v.id} value={v.id} disabled={v.busyOn !== null}>
          {v.name}
          {v.plate ? ` (${v.plate})` : ""}
          {v.busyOn ? `, booked on ${v.busyOn}` : ""}
        </option>
      ))}
    </>
  );
}
