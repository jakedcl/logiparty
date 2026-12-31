"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function StartDemoButton() {
  const { pending } = useFormStatus();
  return (
    <>
      <Button type="submit" className="w-full py-2.5" disabled={pending}>
        {pending ? "Setting up your demo…" : "Start demo"}
      </Button>
      <p role="status" className="sr-only">
        {pending ? "Setting up your demo" : ""}
      </p>
    </>
  );
}
