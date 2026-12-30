import { redirect } from "next/navigation";
import { TeamMembersTable } from "@/components/team/team-members-table";
import { canAccessInternalDashboard, canInviteUsers } from "@/lib/auth/permissions";
import { createStaffInvite } from "@/lib/actions/invites";
import { listOpenJobsByMember, listTeamMembers } from "@/lib/actions/team";
import { requireSession } from "@/lib/org/context";
import { memberRemovalBlockedReason } from "@/lib/team/membership-roles";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default async function TeamPage() {
  const session = await requireSession();
  if (!canInviteUsers(session.user)) redirect("/dashboard");

  const [members, openJobs] = await Promise.all([
    listTeamMembers(session.user.orgId),
    listOpenJobsByMember(session.user.orgId),
  ]);
  const orgAdminCount = members.filter((m) => m.membership.isOrgAdmin).length;
  // Someone who is both staff and a client contact belongs in this list too.
  const internalMembers = members
    .filter((m) => canAccessInternalDashboard(m.membership))
    .map((m) => ({
      ...m,
      openJobs: openJobs[m.user.id] ?? [],
      canRemove:
        memberRemovalBlockedReason({
          actorIsOrgAdmin: session.user.isOrgAdmin,
          isSelf: m.user.id === session.user.id,
          targetIsOrgAdmin: m.membership.isOrgAdmin,
          orgAdminCount,
        }) === null,
    }));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Team"
        description="Invite staff and managers. Set capability tags for crew pickers."
      />

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="app-section-label">
            Members
            <span className="lp-section-meta">({internalMembers.length})</span>
          </h2>
        </div>

        {internalMembers.length === 0 ? (
          <p className="app-empty">
            No team members yet. Use + Invite below.
          </p>
        ) : (
          <TeamMembersTable
            members={internalMembers}
            canEditOrgAdmin={session.user.isOrgAdmin}
          />
        )}

        <details className="group border-t border-[var(--line)] pt-4">
          <summary className="cursor-pointer list-none text-sm text-[var(--ink-2)] hover:text-[var(--ink)] select-none [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="text-[var(--ink-3)] group-open:hidden" aria-hidden>
                +
              </span>
              <span
                className="hidden text-[var(--ink-3)] group-open:inline"
                aria-hidden
              >
                −
              </span>
              Invite team member
            </span>
          </summary>
          <form
            action={createStaffInvite}
            className="mt-3 space-y-3 max-w-lg"
          >
            <label className="app-label">
              Email
              <input
                name="email"
                type="email"
                required
                placeholder="email@company.com"
                className="lp-input mt-1"
              />
            </label>
            <div className="flex flex-wrap gap-4 text-sm text-[var(--ink-2)]">
              {session.user.isOrgAdmin ? (
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" name="isOrgAdmin" /> Org admin
                </label>
              ) : null}
              <label className="flex items-center gap-1.5">
                <input type="checkbox" name="isManager" defaultChecked />{" "}
                Manager
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" name="isStaff" /> Staff (crew picker)
              </label>
            </div>
            <p className="app-table-meta">
              Managers can also be staff — check both to appear in crew
              assignments.
            </p>
            <Button type="submit">Send invite</Button>
          </form>
        </details>
      </section>
    </div>
  );
}
