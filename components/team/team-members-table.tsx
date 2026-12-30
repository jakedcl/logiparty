"use client";

import { useState } from "react";
import {
  removeTeamMember,
  updateMembershipRoles,
  updateStaffTags,
} from "@/lib/actions/team";
import { STAFF_TAGS } from "@/lib/db/schema";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { RemovePersonItem } from "@/components/ui/remove-person-item";
import {
  RowActionItem,
  RowActionsMenu,
} from "@/components/ui/row-actions-menu";
import { SurfaceCard } from "@/components/ui/surface-card";
import { TwoLineCell } from "@/components/ui/two-line-cell";
import { memberRemovalMessage } from "@/lib/team/removal-message";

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
    isClient: boolean;
  };
  user: {
    firstName: string | null;
    lastName: string | null;
    email: string;
  };
  tags: string[];
  canRemove: boolean;
  /** Open jobs they would come off as crew or job lead. */
  openJobs: string[];
};

function displayName(user: MemberRow["user"]) {
  return (
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
    user.email
  );
}

function MemberMenu({ row, onEdit }: { row: MemberRow; onEdit: () => void }) {
  return (
    <RowActionsMenu>
      <RowActionItem onClick={onEdit}>Edit</RowActionItem>
      {row.canRemove ? (
        <RemovePersonItem
          action={removeTeamMember}
          field="membershipId"
          id={row.membership.id}
          message={memberRemovalMessage({
            name: displayName(row.user),
            openJobs: row.openJobs,
            isClient: row.membership.isClient,
          })}
        />
      ) : null}
    </RowActionsMenu>
  );
}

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

  return (
    <SurfaceCard>
      {editing ? (
        <div className="space-y-3 border-b border-[var(--line)] px-4 py-3">
          <p className="text-[13.5px] font-medium text-[var(--ink)]">
            {displayName(editing.user)}
          </p>
          <form
            action={updateMembershipRoles}
            className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm"
          >
            <input type="hidden" name="membershipId" value={editing.membership.id} />
            {canEditOrgAdmin ? (
              <label className="flex items-center gap-1.5 text-[var(--ink-2)]">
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
            <label className="flex items-center gap-1.5 text-[var(--ink-2)]">
              <input
                type="checkbox"
                name="isManager"
                defaultChecked={editing.membership.isManager}
              />
              Manager
            </label>
            <label className="flex items-center gap-1.5 text-[var(--ink-2)]">
              <input
                type="checkbox"
                name="isStaff"
                defaultChecked={editing.membership.isStaff}
              />
              Staff
            </label>
            <button type="submit" className="lp-link-quiet font-medium">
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
                      defaultChecked={editing.tags.includes(tag)}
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
            cellClassName: "app-table-meta",
            render: (row) => roleLabels(row.membership),
          },
          {
            id: "tags",
            header: "Tags",
            cellClassName: "app-table-meta",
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
            headerClassName: "w-[3.5rem]",
            align: "right",
            render: (row) => (
              <MemberMenu row={row} onEdit={() => setEditingId(row.membership.id)} />
            ),
          },
        ]}
        rows={members}
        getRowKey={(row) => row.membership.id}
        mobileCard={(row) => ({
          topEnd: (
            <MemberMenu row={row} onEdit={() => setEditingId(row.membership.id)} />
          ),
          title: displayName(row.user),
          subtitle: row.user.email,
          footer: (
            <span className="app-table-meta">
              {roleLabels(row.membership)}
              {row.membership.isStaff && row.tags.length > 0
                ? ` · ${row.tags.join(", ")}`
                : ""}
            </span>
          ),
        })}
      />
    </SurfaceCard>
  );
}
