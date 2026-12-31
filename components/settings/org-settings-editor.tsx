"use client";

import { FALLBACK_PRIMARY_COLOR } from "@/lib/theme/primary-color";
import {
  DetailFields,
  EditFormActions,
  ViewEdit,
} from "@/components/ui/view-edit";
import { updateOrgSettings } from "@/lib/actions/settings";
import { TIME_ZONE_OPTIONS, timeZoneLabel } from "@/lib/time/zone";

export function OrgSettingsEditor({
  org,
}: {
  org: {
    name: string;
    logoUrl: string | null;
    primaryColor: string | null;
    timeZone: string;
  };
}) {
  const primary = org.primaryColor ?? FALLBACK_PRIMARY_COLOR;
  const zones = TIME_ZONE_OPTIONS.some((z) => z.value === org.timeZone)
    ? TIME_ZONE_OPTIONS
    : [{ value: org.timeZone, label: org.timeZone }, ...TIME_ZONE_OPTIONS];

  return (
    <ViewEdit
      className="max-w-md"
      view={
        <DetailFields
          rows={[
            { label: "Display name", value: org.name },
            { label: "Time zone", value: timeZoneLabel(org.timeZone) },
            {
              label: "Logo URL",
              value: org.logoUrl ? (
                <a
                  href={org.logoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[var(--ink)] underline underline-offset-2 break-all"
                >
                  {org.logoUrl}
                </a>
              ) : null,
            },
            {
              label: "Primary color",
              value: (
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block size-4 rounded border border-[var(--line)]"
                    style={{ backgroundColor: primary }}
                    aria-hidden
                  />
                  <span className="font-mono text-xs">{primary}</span>
                </span>
              ),
            },
          ]}
        />
      }
      edit={({ onCancel }) => (
        <form
          action={async (formData) => {
            await updateOrgSettings(formData);
            onCancel();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="name" className="block text-sm font-medium mb-1">
              Display name
            </label>
            <input
              id="name"
              name="name"
              defaultValue={org.name}
              required
              className="lp-input"
            />
          </div>
          <div>
            <label
              htmlFor="timeZone"
              className="block text-sm font-medium mb-1"
            >
              Time zone
            </label>
            <select
              id="timeZone"
              name="timeZone"
              defaultValue={org.timeZone}
              className="lp-input"
              aria-describedby="timeZone-help"
            >
              {zones.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </select>
            <p id="timeZone-help" className="app-table-meta mt-1">
              Used for every time in this workspace and the client portal. If
              you change it, jobs you already scheduled keep the same real
              moment, so their shown times shift. Check them after saving.
            </p>
          </div>
          <div>
            <label htmlFor="logoUrl" className="block text-sm font-medium mb-1">
              Logo URL
            </label>
            <input
              id="logoUrl"
              name="logoUrl"
              type="text"
              inputMode="url"
              pattern="(https?:\/\/|\/[^\/]).*"
              title="A web address starting with https://"
              defaultValue={org.logoUrl ?? ""}
              placeholder="https://..."
              className="lp-input"
            />
          </div>
          <div>
            <label
              htmlFor="primaryColor"
              className="block text-sm font-medium mb-1"
            >
              Primary color
            </label>
            <input
              id="primaryColor"
              name="primaryColor"
              type="color"
              defaultValue={primary}
              className="h-10 w-20 border rounded"
            />
          </div>
          <EditFormActions onCancel={onCancel} />
        </form>
      )}
    />
  );
}
