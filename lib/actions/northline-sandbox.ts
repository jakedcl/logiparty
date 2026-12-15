"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { auth, signIn } from "@/lib/auth";
import { absoluteRedirectUrl } from "@/lib/auth/redirect";
import { resolveSandboxReturnPath } from "@/lib/northline-sandbox/job-return-path";
import {
  assertNorthlineSandboxRequest,
  sandboxPersonaPassword,
} from "@/lib/northline-sandbox/gate";
import {
  getSandboxPersona,
  sandboxPersonaRoleFlags,
} from "@/lib/northline-sandbox/personas";
import { resetNorthlineSandboxWorkspace } from "@/lib/northline-sandbox/restore";
import {
  NORTHLINE_SANDBOX_DEFAULT_PERSONA_EMAIL,
} from "@/lib/northline-sandbox/fixture";
import { resetNorthlinePublicDemoInstance } from "@/lib/northline-sandbox/reset-instance";
import {
  instanceScopedEmail,
  publicDemoInstanceIdFromSession,
  sandboxPersonasForInstance,
} from "@/lib/northline-sandbox/public-demo";
import { northlineSandboxMode } from "@/lib/northline-sandbox/sandbox-mode";
import { setSandboxNyDateKey, shiftSandboxDay } from "@/lib/northline-sandbox/workspace";

export async function northlineSandboxShiftDay(
  formData: FormData
): Promise<void> {
  await assertNorthlineSandboxRequest();
  const raw = String(formData.get("delta") ?? "0");
  const delta = raw === "prev" ? -1 : raw === "next" ? 1 : Number(raw);
  if (!Number.isFinite(delta) || Math.trunc(delta) !== delta) {
    throw new Error("Invalid day delta");
  }
  await shiftSandboxDay(delta);
}

export async function northlineSandboxSetDate(
  formData: FormData
): Promise<void> {
  await assertNorthlineSandboxRequest();
  const dateKey = String(formData.get("date") ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error("Invalid date");
  }
  await setSandboxNyDateKey(dateKey);
}

export async function northlineSandboxSwitchPersona(
  formData: FormData
): Promise<void> {
  await assertNorthlineSandboxRequest();
  const session = await auth();
  if (!session?.user.orgSlug) throw new Error("Missing session org");
  const personaId = String(formData.get("persona") ?? "");
  const basePersona = getSandboxPersona(personaId);
  if (!basePersona) throw new Error("Unknown persona");

  const instanceId = publicDemoInstanceIdFromSession(session);
  const persona = instanceId
    ? sandboxPersonasForInstance(instanceId).find((p) => p.id === personaId)
    : basePersona;
  if (!persona) throw new Error("Unknown persona");

  const headersList = await headers();
  const returnTo = String(formData.get("returnTo") ?? persona.redirectPath);
  const password = sandboxPersonaPassword();

  try {
    await signIn("credentials", {
      email: persona.email,
      password,
      orgSlug: session.user.orgSlug,
      redirectTo: absoluteRedirectUrl(
        headersList,
        resolveSandboxReturnPath({
          returnTo,
          ...sandboxPersonaRoleFlags(basePersona),
          defaultPath: persona.redirectPath,
        })
      ),
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "digest" in error &&
      String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }
    redirect(absoluteRedirectUrl(headersList, "/login?error=1"));
  }
}

export async function northlineSandboxReset(): Promise<void> {
  await assertNorthlineSandboxRequest();
  const session = await auth();
  const headersList = await headers();
  const password = sandboxPersonaPassword();
  const passwordHash = await bcrypt.hash(password, 10);
  const mode = northlineSandboxMode();

  const instanceId = session ? publicDemoInstanceIdFromSession(session) : null;
  if (mode === "public" && instanceId && session?.user.orgSlug) {
    await resetNorthlinePublicDemoInstance(
      instanceId,
      session.user.orgSlug,
      passwordHash
    );
    const defaultEmail = instanceScopedEmail(
      NORTHLINE_SANDBOX_DEFAULT_PERSONA_EMAIL,
      instanceId
    );
    try {
      await signIn("credentials", {
        email: defaultEmail,
        password,
        orgSlug: session.user.orgSlug,
        redirectTo: absoluteRedirectUrl(headersList, "/dashboard"),
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error &&
        "digest" in error &&
        String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")
      ) {
        throw error;
      }
      redirect(absoluteRedirectUrl(headersList, "/login?error=1"));
    }
    return;
  }

  await resetNorthlineSandboxWorkspace(passwordHash);

  try {
    await signIn("credentials", {
      email: NORTHLINE_SANDBOX_DEFAULT_PERSONA_EMAIL,
      password,
      orgSlug: "northline",
      redirectTo: absoluteRedirectUrl(headersList, "/dashboard"),
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "digest" in error &&
      String((error as { digest?: string }).digest).startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }
    redirect(absoluteRedirectUrl(headersList, "/login?error=1"));
  }
}