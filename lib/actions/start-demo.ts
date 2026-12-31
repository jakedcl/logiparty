"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { signIn } from "@/lib/auth";
import { absoluteRedirectUrl } from "@/lib/auth/redirect";
import { sandboxPersonaPassword } from "@/lib/northline-sandbox/gate";
import {
  NORTHLINE_PUBLIC_DEMO_COOKIE,
  isNorthlinePublicDemoDeployed,
} from "@/lib/northline-sandbox/public-demo";
import { provisionNorthlinePublicDemo } from "@/lib/northline-sandbox/provision";

/** Build (or reopen) this visitor's demo copy and sign them in. */
export async function startDemo(): Promise<void> {
  if (!isNorthlinePublicDemoDeployed()) redirect("/demo");

  const password = sandboxPersonaPassword();
  const passwordHash = await bcrypt.hash(password, 10);
  const cookieStore = await cookies();
  const existing = cookieStore.get(NORTHLINE_PUBLIC_DEMO_COOKIE)?.value ?? null;
  const provisioned = await provisionNorthlinePublicDemo(passwordHash, existing);

  cookieStore.set(NORTHLINE_PUBLIC_DEMO_COOKIE, provisioned.instanceId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  });

  const headersList = await headers();
  try {
    await signIn("credentials", {
      email: provisioned.defaultPersonaEmail,
      password,
      orgSlug: provisioned.orgSlug,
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
