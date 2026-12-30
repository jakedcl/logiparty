"use client";

import { useTransition } from "react";
import { RowActionItem } from "@/components/ui/row-actions-menu";

/**
 * "Remove" row action with a native confirm. Calls the server action directly:
 * the menu closes on click, which would unmount a form before it submits.
 */
export function RemovePersonItem({
  action,
  field,
  id,
  message,
}: {
  action: (formData: FormData) => Promise<void>;
  field: string;
  id: string;
  message: string;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <RowActionItem
      destructive
      disabled={pending}
      onClick={() => {
        if (!window.confirm(message)) return;
        const formData = new FormData();
        formData.set(field, id);
        startTransition(() => action(formData));
      }}
    >
      Remove
    </RowActionItem>
  );
}
