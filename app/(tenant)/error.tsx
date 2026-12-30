"use client";

import { ErrorNotice, type ErrorPageProps } from "@/components/error/error-notice";
import { OrgTheme } from "@/components/layout/org-theme";

/** Login, invite and reset pages, plus failures in the dashboard or portal shell. */
export default function TenantError(props: ErrorPageProps) {
  return (
    <OrgTheme>
      <main className="flex min-h-screen items-center justify-center px-6 py-16">
        <ErrorNotice {...props} />
      </main>
    </OrgTheme>
  );
}
