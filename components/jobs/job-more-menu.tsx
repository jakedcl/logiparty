"use client";

import Link from "next/link";
import { useRef } from "react";
import { DuplicateJobModal } from "@/components/jobs/duplicate-job-modal";
import { RowActionItem, RowActionsMenu } from "@/components/ui/row-actions-menu";

type Props = {
  jobId: string;
  defaultLoadInStart: string;
  defaultLoadInEnd: string;
  defaultLoadOutStart: string;
  defaultLoadOutEnd: string;
};

/** Everything done to a job as a whole, behind one button. */
export function JobMoreMenu(props: Props) {
  const duplicateRef = useRef<HTMLDialogElement>(null);
  const href = `/dashboard/jobs/${props.jobId}`;

  return (
    <>
      <RowActionsMenu text="More" menuClassName="lp-popover min-w-[11rem] py-1">
        <Link href={`${href}/print`} role="menuitem" className="lp-menu-item">
          Print run sheet
        </Link>
        <Link href={`${href}/pull-list`} role="menuitem" className="lp-menu-item">
          Print pull list
        </Link>
        <RowActionItem onClick={() => duplicateRef.current?.showModal()}>
          Duplicate job
        </RowActionItem>
      </RowActionsMenu>
      <DuplicateJobModal dialogRef={duplicateRef} {...props} />
    </>
  );
}
