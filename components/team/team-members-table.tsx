"use client";

import { useState } from "react";
import {
  updateMembershipRoles,
  updateStaffTags,
} from "@/lib/actions/team";
import { STAFF_TAGS } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { SurfaceCard } from "@/components/ui/surface-card";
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

type MemberRow = {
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
};

export function TeamMembersTable({
  members,
  canEditOrgAdmin,
}: {
  members: MemberRow[];
  canEditOrgAdmin: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = editingId
    ? members.find((m) => m.membership.id === editingId)
    : undefined;

  const displayName = (user: MemberRow["user"]) =>
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.email;

  return (
    <SurfaceCard>
      {editing ? (
        <div className="space-y-3 border-b border-[var(--line)] bg-neutral-50/40 px-4 py-3">
          <p className="text-sm font-medium text-neutral-900">
            {displayName(editing.user)}
          </p>
          <form
            action={updateMembershipRoles}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm"
          >
            <input type="hidden" name="membershipId" value={editing.membership.id} />
            {canEditOrgAdmin ? (
              <label className="flex items-center gap-1.5 text-neutral-700">
                <input
                  type="checkbox"
                  name="isOrgAdmin"
                  defaultChecked={editing.membership.isOrgAdmin}
                />
                Admin
              </label>
            ) : editing.membership.isOrgAdmin ? (
              <input type="hidden" name="isOrgAdmin" value="on" />
            ) : null}
            <label className="flex items-center gap-1.5 text-neutral-700">
              <input
                type="checkbox"
                name="isManager"
                defaultChecked={editing.membership.isManager}
              />
              Manager
            </label>
            <label className="flex items-center gap-1.5 text-neutral-700">
              <input
                type="checkbox"
                name="isStaff"
                defaultChecked={editing.membership.isStaff}
              />
              Staff
            </label>
            <button
              type="submit"
              className="text-sm text-neutral-700 hover:text-neutral-900 font-medium"
            >
              Save roles
            </button>
          </form>
          {editing.membership.isStaff ? (
            <form action={updateStaffTags} className="space-y-1.5">
              <input
                type="hidden"
                name="membershipId"
                value={editing.membership.id}
              />
              <p className="text-xs text-neutral-500">Capability tags</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                {STAFF_TAGS.map((tag) => (
                  <label
                    key={tag}
                    className="flex items-center gap-1.5 text-neutral-700"
                  >
                    <input
                      type="checkbox"
                      name={`tag-${tag}`}
                      defaultChecked={editing.tags.includes(tag)}
                    />
                    {tag}
                  </label>
                ))}
                <button
                  type="submit"
                  className="text-sm text-neutral-700 hover:text-neutral-900 font-medium"
                >
                  Save tags
                </button>
              </div>
            </form>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setEditingId(null)}
          >
            Done
          </Button>
        </div>
      ) : null}
      <DataTable
        columns={[
          {
            id: "member",
            header: "Member",
            render: (row) => (
              <TwoLineCell
                primary={displayName(row.user)}
                secondary={row.user.email}
              />
            ),
          },
          {
            id: "roles",
            header: "Roles",
            headerClassName: "w-[10rem]",
            render: (row) => roleLabels(row.membership),
          },
          {
            id: "tags",
            header: "Tags",
            render: (row) =>
              row.membership.isStaff
                ? row.tags.length > 0
                  ? row.tags.join(", ")
                  : "—"
                : "—",
          },
          {
            id: "edit",
            header: "",
            headerClassName: "w-[5rem]",
            align: "right",
            render: (row) => (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingId(row.membership.id)}
              >
                Edit
              </Button>
            ),
          },
        ]}
        rows={members}
        getRowKey={(row) => row.membership.id}
        mobileCard={(row) => ({
          title: displayName(row.user),
          subtitle: row.user.email,
          footer: (
            <span className="text-xs text-neutral-500">
              {roleLabels(row.membership)}
            </span>
          ),
        })}
      />
    </SurfaceCard>
  );
}