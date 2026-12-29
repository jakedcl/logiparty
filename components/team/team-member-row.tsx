"use client";

import { useState } from "react";
import {
  updateMembershipRoles,
  updateStaffTags,
} from "@/lib/actions/team";
import { STAFF_TAGS } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import {
  RowActionItem,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu";
import { TwoLineCell } from "@/components/ui/two-line-cell";

function roleLabels(m: {
  isOrgAdmin: boolean;
  isManager: boolean;
  isStaff: boolean;
}): string {
  const parts: string[] = [];
  if (m.isOrgAdmin) parts.push("Admin");
  if (m.isManager) parts.push("Manager");
  if (m.isStaff) parts.push("Staff");
  return parts.length > 0 ? parts.join(", ") : "No roles";
}

export function TeamMemberRow({
  membership,
  user,
  tags,
  canEditOrgAdmin = false,
}: {
  membership: {
    id: string;
    isOrgAdmin: boolean;
    isManager: boolean;
    isStaff: boolean;
  };
  user: {
    firstName: string | null;
    lastName: string | null;
    email: string;
  };
  tags: string[];
  canEditOrgAdmin?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.email;

  return (
    <li className="px-3 py-3 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <TwoLineCell primary={displayName} secondary={user.email} />
        {!editing ? (
          <RowActionsMenu>
            <RowActionItem onClick={() => setEditing(true)}>Edit</RowActionItem>
          </RowActionsMenu>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => setEditing(false)}
          >
            Cancel
          </Button>
        )}
      </div>

      {!editing ? (
        <div className="space-y-1 text-sm">
          <p className="text-[var(--ink-2)]">
            <span className="app-table-meta">Roles:</span>{" "}
            {roleLabels(membership)}
          </p>
          {membership.isStaff ? (
            <p className="text-[var(--ink-2)]">
              <span className="app-table-meta">Tags:</span>{" "}
              {tags.length > 0 ? (
                tags.join(", ")
              ) : (
                <span className="app-table-meta">None</span>
              )}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <form
            action={updateMembershipRoles}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm"
          >
            <input type="hidden" name="membershipId" value={membership.id} />
            {canEditOrgAdmin ? (
              <label className="flex items-center gap-1.5 text-[var(--ink-2)]">
                <input
                  type="checkbox"
                  name="isOrgAdmin"
                  defaultChecked={membership.isOrgAdmin}
                />
                Admin
              </label>
            ) : membership.isOrgAdmin ? (
              <input type="hidden" name="isOrgAdmin" value="on" />
            ) : null}
            <label className="flex items-center gap-1.5 text-[var(--ink-2)]">
              <input
                type="checkbox"
                name="isManager"
                defaultChecked={membership.isManager}
              />
              Manager
            </label>
            <label className="flex items-center gap-1.5 text-[var(--ink-2)]">
              <input
                type="checkbox"
                name="isStaff"
                defaultChecked={membership.isStaff}
              />
              Staff
            </label>
            <button type="submit" className="lp-link-quiet font-medium">
              Save roles
            </button>
          </form>

          {membership.isStaff ? (
            <form action={updateStaffTags} className="space-y-1.5">
              <input type="hidden" name="membershipId" value={membership.id} />
              <p className="app-table-meta">Capability tags</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                {STAFF_TAGS.map((tag) => (
                  <label
                    key={tag}
                    className="flex items-center gap-1.5 text-[var(--ink-2)]"
                  >
                    <input
                      type="checkbox"
                      name={`tag-${tag}`}
                      defaultChecked={tags.includes(tag)}
                    />
                    {tag}
                  </label>
                ))}
                <button type="submit" className="lp-link-quiet font-medium">
                  Save tags
                </button>
              </div>
            </form>
          ) : null}
        </div>
      )}
    </li>
  );
}
