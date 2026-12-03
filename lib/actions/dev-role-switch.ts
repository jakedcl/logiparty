"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn } from "@/lib/auth";
import { absoluteRedirectUrl } from "@/lib/auth/redirect";
import {
  getDevPersona,
  isDevRoleSwitchAllowed,
} from "@/lib/dev/role-switch";
import { getOrgSlugFromHeaders } from "@/lib/org/subdomain";

export async function switchDevPersona(formData: FormData): Promise<void> {
  if (!isDevRoleSwitchAllowed()) {
    throw new Error("Dev role switch is disabled");
  }

  const seedPassword = process.env.DEV_PERSONA_SEED_PASSWORD?.trim();
  if (!seedPassword) {
    throw new Error("Dev persona password is not configured");
  }

  const headersList = await headers();
  // Prefer host / middleware slug so personas match the tenant you're on
  // (not a stale session org from another subdomain cookie).
  const orgSlug = getOrgSlugFromHeaders(headersList);
  if (!orgSlug) {
    throw new Error("No organization context");
  }

  const personaId = String(formData.get("persona") ?? "");
  const persona = getDevPersona(personaId, orgSlug);
  if (!persona) {
    throw new Error("Unknown persona");
  }

  try {
    await signIn("credentials", {
      email: persona.email,
      password: seedPassword,
      orgSlug,
      redirectTo: absoluteRedirectUrl(headersList, persona.redirectPath),
    });
  } catch (error) {
    // Auth.js throws a redirect on success — rethrow so Next.js handles it.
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
