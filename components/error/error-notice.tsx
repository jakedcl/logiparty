"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/monitoring/report-client-error";

export type ErrorPageProps = { error: unknown; retry: () => void };

function digestOf(error: unknown): string | undefined {
  return error instanceof Error && "digest" in error
    ? String(error.digest)
    : undefined;
}

/**
 * Shared error message with a retry button. Neutral wording, so tenant pages
 * stay white-label. Shows a support reference, never the error itself.
 */
export function ErrorNotice({
  error,
  retry,
  buttonClassName = "lp-btn",
}: ErrorPageProps & { buttonClassName?: string }) {
  const digest = digestOf(error);

  useEffect(() => {
    // A digest means the server threw it and onRequestError already sent it.
    if (!digest) reportClientError(error);
  }, [error, digest]);

  return (
    <div role="alert">
      <h1 className="text-2xl font-semibold tracking-tight">
        Something went wrong
      </h1>
      <p className="mt-3 max-w-md text-sm opacity-75">
        This page could not load. Try again, and if it keeps happening let us
        know what you were doing.
      </p>
      {digest ? (
        <p className="mt-2 text-xs opacity-75">Reference: {digest}</p>
      ) : null}
      <button
        type="button"
        onClick={() => retry()}
        className={`mt-6 ${buttonClassName}`}
      >
        Try again
      </button>
    </div>
  );
}
