import Link from "next/link";
import { Calendar } from "lucide-react";
import {
  canManageJobs,
  canSubmitAvailability,
} from "@/lib/auth/permissions";
import type { Session } from "next-auth";
import { Button } from "@/components/ui/button";

type Props = {
  user: Session["user"];
};

/** Desktop top bar: Time off (secondary) + New job (primary). */
export function WorkspaceTopbarActions({ user }: Props) {
  const isManager = canManageJobs(user);
  const canTimeOff = canSubmitAvailability(user);

  return (
    <div className="hidden shrink-0 items-center gap-2 lg:flex">
    {canTimeOff ? (
      <Button variant="outline" size="sm" asChild className="gap-1.5">
        <Link href="/dashboard/settings/time-off">
          <Calendar className="h-4 w-4" strokeWidth={1.6} aria-hidden />
          Time off
        </Link>
      </Button>
    ) : null}
    {isManager ? (
      <Button size="sm" asChild>
        <Link href="/dashboard/jobs?new=1">+ New job</Link>
      </Button>
    ) : null}
    </div>
  );
}