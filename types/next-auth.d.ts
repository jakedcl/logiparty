import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    orgId: string;
    orgSlug: string;
    orgName: string;
    isOrgAdmin: boolean;
    isManager: boolean;
    isStaff: boolean;
    isClient: boolean;
    passwordVersion?: string;
  }

  interface Session {
    /** From the cookie; checked and dropped by `auth()`. */
    passwordVersion?: string;
    /** Set by `auth()` when the cookie's role flags are out of date. */
    rolesChanged?: boolean;
    user: {
      id: string;
      email: string;
      name?: string | null;
      orgId: string;
      orgSlug: string;
      orgName: string;
      isOrgAdmin: boolean;
      isManager: boolean;
      isStaff: boolean;
      isClient: boolean;
      /** Present on Northline sandbox sessions — stale after workspace reset. */
      northlineSandboxResetGeneration?: number;
      /** Public try-it demo copy id (sandbox database only). */
      northlinePublicDemoInstanceId?: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    orgId?: string;
    orgSlug?: string;
    orgName?: string;
    isOrgAdmin?: boolean;
    isManager?: boolean;
    isStaff?: boolean;
    isClient?: boolean;
    passwordVersion?: string;
    northlineSandboxResetGeneration?: number;
    northlinePublicDemoInstanceId?: string;
  }
}
