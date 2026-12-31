"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** Row button that saves in one tap. Blocks a second tap while it saves. */
export function SaveButton({
  label,
  children,
}: {
  /** Read aloud, since many rows share the same short text. */
  label: string;
  children: ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="outline"
      size="sm"
      aria-label={label}
      disabled={pending}
    >
      {pending ? "Saving…" : children}
    </Button>
  );
}
