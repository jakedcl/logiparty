/** Whether toggling org-admin off this membership would leave the org with zero admins. */
export function wouldRemoveLastOrgAdmin(args: {
  targetWasOrgAdmin: boolean;
  nextIsOrgAdmin: boolean;
  orgAdminCount: number;
}): boolean {
  if (!args.targetWasOrgAdmin || args.nextIsOrgAdmin) return false;
  return args.orgAdminCount <= 1;
}

/** Non-admins must not grant or revoke the org-admin flag. */
export function orgAdminFlagChangeForbidden(args: {
  actorIsOrgAdmin: boolean;
  currentIsOrgAdmin: boolean;
  nextIsOrgAdmin: boolean;
}): boolean {
  if (args.currentIsOrgAdmin === args.nextIsOrgAdmin) return false;
  return !args.actorIsOrgAdmin;
}

/**
 * Why `actor` may not remove this team member, or null when they may. The Team
 * page hides the action with the same rule the server enforces.
 */
export function memberRemovalBlockedReason(args: {
  actorIsOrgAdmin: boolean;
  isSelf: boolean;
  targetIsOrgAdmin: boolean;
  orgAdminCount: number;
}): string | null {
  if (args.isSelf) return "You cannot remove yourself";
  const { targetIsOrgAdmin } = args;
  if (
    orgAdminFlagChangeForbidden({
      actorIsOrgAdmin: args.actorIsOrgAdmin,
      currentIsOrgAdmin: targetIsOrgAdmin,
      nextIsOrgAdmin: false,
    })
  ) {
    return "Forbidden";
  }
  if (
    wouldRemoveLastOrgAdmin({
      targetWasOrgAdmin: targetIsOrgAdmin,
      nextIsOrgAdmin: false,
      orgAdminCount: args.orgAdminCount,
    })
  ) {
    return "Cannot remove the last organization admin";
  }
  return null;
}
