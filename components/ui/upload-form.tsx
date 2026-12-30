"use client";

import { startTransition, useActionState, useRef, type ReactNode } from "react";
import { submitUpload } from "@/lib/storage/send-large-files";

/**
 * Form for an upload action that returns `{ error }` when the file is refused.
 * Shows the message in place and keeps what was typed.
 */
export function UploadForm({
  action,
  className,
  children,
}: {
  action: (formData: FormData) => Promise<{ error: string } | void>;
  className?: string;
  children: ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [result, submit, pending] = useActionState(
    async (_previous: { error: string } | void, formData: FormData) => {
      const outcome = await submitUpload(action, formData);
      if (!outcome?.error) formRef.current?.reset();
      return outcome;
    },
    undefined
  );

  return (
    <form
      ref={formRef}
      action={submit}
      className={className}
      onSubmit={(event) => {
        // Submitting by hand stops React clearing the form when a file is refused.
        event.preventDefault();
        if (pending) return;
        const formData = new FormData(event.currentTarget);
        startTransition(() => submit(formData));
      }}
    >
      {children}
      {pending ? (
        <p role="status" className="text-sm text-neutral-500 sm:col-span-2">
          Saving…
        </p>
      ) : result?.error ? (
        <p role="alert" className="text-sm text-red-700 sm:col-span-2">
          {result.error}
        </p>
      ) : null}
    </form>
  );
}
