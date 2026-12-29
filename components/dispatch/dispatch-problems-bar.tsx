"use client";

import { useState } from "react";
import { DispatchAssignSheet } from "@/components/dispatch/dispatch-assign-sheet";
import {
  dispatchProblemsHeadline,
  type DispatchProblem,
} from "@/lib/jobs/dispatch-alerts";

type Props = {
  problems: DispatchProblem[];
};

export function DispatchProblemsBar({ problems }: Props) {
  const [active, setActive] = useState<DispatchProblem | null>(null);

  if (problems.length === 0) return null;

  return (
    <>
      <div
        className="rounded-[10px] border border-[var(--line)] bg-white px-3 py-2"
        role="status"
      >
        <p className="text-[13px] font-medium text-[var(--ink)]">
          {dispatchProblemsHeadline(problems.length)}
          <span className="ml-1.5 font-normal text-[var(--ink-3)]">
            · today and tomorrow
          </span>
        </p>
        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
          {problems.map((problem) => (
            <li key={problem.id}>
              <button
                type="button"
                className="lp-link-quiet text-left text-[13px]"
                onClick={() => setActive(problem)}
              >
                {problem.summary}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {active ? (
        <DispatchAssignSheet
          jobId={active.jobId}
          jobName={active.jobName}
          runKind={active.runKind}
          open
          onOpenChange={(open) => {
            if (!open) setActive(null);
          }}
        />
      ) : null}
    </>
  );
}
