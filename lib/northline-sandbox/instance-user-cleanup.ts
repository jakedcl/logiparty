import {
  NORTHLINE_FIXTURE_EMAILS,
  instanceScopedEmail,
  parseInstanceIdFromEmail,
} from "@/lib/northline-sandbox/instance-emails";

/** Fixture user mailboxes created for one public demo visitor copy. */
export function publicDemoInstanceUserEmails(
  instanceId: string
): readonly string[] {
  return NORTHLINE_FIXTURE_EMAILS.map((base) =>
    instanceScopedEmail(base, instanceId)
  );
}

/**
 * True when this global user row was created for one visitor copy only and
 * has no remaining memberships (private sandbox and other orgs are unaffected).
 */
export function shouldDeleteUserOnPublicDemoCleanup(
  email: string,
  instanceId: string,
  hasOrgMembership: boolean
): boolean {
  if (hasOrgMembership) return false;
  return parseInstanceIdFromEmail(email) === instanceId;
}