"use client";

import type { ComponentProps } from "react";
import { ActionForm } from "@/components/ui/action-form";
import { submitUpload } from "@/lib/storage/send-large-files";

/** ActionForm that sends files too big for one request ahead of the action. */
export function UploadForm({
  action,
  ...props
}: ComponentProps<typeof ActionForm>) {
  return (
    <ActionForm {...props} action={(formData) => submitUpload(action, formData)} />
  );
}
