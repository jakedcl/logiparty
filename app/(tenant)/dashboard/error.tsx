"use client";

import { ErrorNotice, type ErrorPageProps } from "@/components/error/error-notice";

/** Renders inside the app shell, so navigation keeps working. */
export default function PageError(props: ErrorPageProps) {
  return (
    <div className="py-10">
      <ErrorNotice {...props} />
    </div>
  );
}
