"use client";

import { ErrorNotice, type ErrorPageProps } from "@/components/error/error-notice";
import "./globals.css";

/** Last resort when the root layout fails. Any host can land here, so no brand. */
export default function GlobalError(props: ErrorPageProps) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <title>Something went wrong</title>
        <main className="lp-app flex min-h-screen items-center justify-center px-6 py-16">
          <ErrorNotice {...props} />
        </main>
      </body>
    </html>
  );
}
