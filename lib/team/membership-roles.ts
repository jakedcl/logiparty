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