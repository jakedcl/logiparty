import type { NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { orgMemberships, organizations, users } from "@/lib/db/schema";
import { authRedirectCallback } from "@/lib/auth/redirect";
import { loginAllowed, recordLoginSuccess } from "@/lib/auth/rate-limit";
import { verifyPassword } from "@/lib/auth/credentials";
import {
  currentRoles,
  loadLiveMembership,
  passwordVersion,
} from "@/lib/auth/live-session";
import {
  instanceIdFromOrgSlug,
  isPublicDemoOrgSlug,
  sandboxWorkspaceIdForOrgSlug,
} from "@/lib/northline-sandbox/public-demo";
import { isNorthlineSandboxFeaturesEnabled } from "@/lib/northline-sandbox/sandbox-mode";
import { getSandboxWorkspaceById } from "@/lib/northline-sandbox/workspace";

const isProd = process.env.NODE_ENV === "production";

export const authConfig = {
  trustHost: true,
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        orgSlug: { label: "Organization", type: "text" },
      },
      async authorize(credentials) {
        if (!db) return null;
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;
        const orgSlug = credentials?.orgSlug as string | undefined;
        if (!email || !password || !orgSlug) return null;

        if (!(await loginAllowed(orgSlug, email))) return null;

        const [[org], [user]] = await Promise.all([
          db
            .select()
            .from(organizations)
            .where(eq(organizations.slug, orgSlug))
            .limit(1),
          db
            .select()
            .from(users)
            .where(eq(users.email, email.toLowerCase()))
            .limit(1),
        ]);

        // Always pay for one bcrypt comparison, even for unknown orgs/users,
        // so response time does not reveal which accounts exist.
        const passwordOk = await verifyPassword(user?.passwordHash, password);
        if (!org || !user || !passwordOk) return null;

        const [mem] = await db
          .select()
          .from(orgMemberships)
          .where(
            and(
              eq(orgMemberships.orgId, org.id),
              eq(orgMemberships.userId, user.id)
            )
          )
          .limit(1);
        if (!mem) return null;

        await recordLoginSuccess(orgSlug, email);

        return {
          id: user.id,
          email: user.email,
          name:
            [user.firstName, user.lastName].filter(Boolean).join(" ") ||
            user.email,
          orgId: org.id,
          orgSlug: org.slug,
          orgName: org.name,
          isOrgAdmin: mem.isOrgAdmin,
          isManager: mem.isManager,
          isStaff: mem.isStaff,
          isClient: mem.isClient,
          passwordVersion: passwordVersion(user.passwordHash),
        };
      },
    }),
  ],
  pages: {
    signIn: "/login",
  },
  useSecureCookies: isProd,
  cookies: {
    sessionToken: {
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
      },
    },
  },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  callbacks: {
    redirect: authRedirectCallback,
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.orgId = user.orgId;
        token.orgSlug = user.orgSlug;
        token.orgName = user.orgName;
        token.isOrgAdmin = user.isOrgAdmin;
        token.isManager = user.isManager;
        token.isStaff = user.isStaff;
        token.isClient = user.isClient;
        token.passwordVersion = user.passwordVersion;
        if (
          isNorthlineSandboxFeaturesEnabled() &&
          (user.orgSlug === "northline" || isPublicDemoOrgSlug(user.orgSlug))
        ) {
          if (isPublicDemoOrgSlug(user.orgSlug)) {
            token.northlinePublicDemoInstanceId = instanceIdFromOrgSlug(
              user.orgSlug
            ) ?? undefined;
          }
          const workspaceId = sandboxWorkspaceIdForOrgSlug(user.orgSlug);
          const workspace = workspaceId
            ? await getSandboxWorkspaceById(workspaceId)
            : null;
          if (workspace) {
            token.northlineSandboxResetGeneration = workspace.resetGeneration;
          }
        }
      }
      // Browsers can trigger "update" too, so roles come from the database and
      // never from `session`. Returning null clears the cookie.
      if (trigger === "update") {
        const roles = currentRoles(
          token.passwordVersion,
          await loadLiveMembership(token.orgId as string, token.sub!)
        );
        if (!roles) return null;
        Object.assign(token, roles);
      }
      if (trigger === "update" && session?.user?.name != null) {
        token.name = session.user.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub!;
        session.user.orgId = token.orgId as string;
        session.user.orgSlug = token.orgSlug as string;
        session.user.orgName = token.orgName as string;
        session.user.isOrgAdmin = token.isOrgAdmin as boolean;
        session.user.isManager = token.isManager as boolean;
        session.user.isStaff = token.isStaff as boolean;
        session.user.isClient = token.isClient as boolean;
        session.user.northlineSandboxResetGeneration =
          token.northlineSandboxResetGeneration;
        session.user.northlinePublicDemoInstanceId =
          token.northlinePublicDemoInstanceId;
        session.passwordVersion = token.passwordVersion;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
