import {
  canAccessClientPortal,
  canManageJobs,
  canViewMyJobs,
} from "@/lib/auth/permissions";

/**
 * Pick a post–role-switch path, keeping the current job open when the new
 * persona is allowed to view it.
 */
export function resolveSandboxReturnPath(args: {
  returnTo: string;
  isOrgAdmin: boolean;
  isManager: boolean;
  isStaff: boolean;
  isClient: boolean;
  defaultPath: "/dashboard" | "/portal";
}): "/dashboard" | "/portal" | string {
  const { returnTo, defaultPath } = args;
  const path = returnTo.startsWith("/") ? returnTo.split("?")[0] : "";

  const dashboardJob = /^\/dashboard\/jobs\/[^/]+$/.test(path);
  const myJob = /^\/dashboard\/my-jobs\/[^/]+$/.test(path);
  const portalJob = /^\/portal\/jobs\/[^/]+$/.test(path);

  if (dashboardJob && canManageJobs(args)) return returnTo;
  if (myJob && canViewMyJobs(args)) return returnTo;
  if (portalJob && canAccessClientPortal(args)) return returnTo;

  if (path.startsWith("/portal") && canAccessClientPortal(args)) {
    return returnTo;
  }
  if (path.startsWith("/dashboard") && !args.isClient) {
    return returnTo;
  }

  return defaultPath;
}