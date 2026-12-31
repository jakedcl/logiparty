"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { JobStage } from "@/lib/jobs/stages";

/**
 * Puts the stage a job opened on into the address. Without it, saving something
 * that moves the job along would also switch the tab being used. It has to go
 * through the router: a form save re-renders the address the router knows.
 */
export function KeepStageInUrl({ stage }: { stage: JobStage }) {
  const router = useRouter();
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("stage") === stage) return;
    url.searchParams.set("stage", stage);
    router.replace(`${url.pathname}${url.search}${url.hash}`, { scroll: false });
  }, [router, stage]);
  return null;
}
