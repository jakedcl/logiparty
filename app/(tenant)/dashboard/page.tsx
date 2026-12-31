import Link from "next/link";
import { redirect } from "next/navigation";
import { TodayRuns, type TodayRun } from "@/components/today/today-runs";
import { WaitingOnYou } from "@/components/today/waiting-on-you";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { UnderlineTabs } from "@/components/ui/underline-tabs";
import { loadDispatch } from "@/lib/actions/dispatch";
import { listNotifications } from "@/lib/actions/notifications";
import { canManageJobs } from "@/lib/auth/permissions";
import { formatJobDate } from "@/lib/format/date";
import { startOfBusinessDay } from "@/lib/jobs/dispatch";
import {
  dispatchHeadline,
  dispatchRunKey,
  groupProblemsByRun,
} from "@/lib/jobs/dispatch-alerts";
import {
  dispatchWeekDayKeys,
  jobsCalendarDayHref,
} from "@/lib/jobs/dispatch-week";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { timeZoneLabel } from "@/lib/time/zone";

type Props = {
  searchParams: Promise<{ day?: string | string[] }>;
};

function weekday(date: Date, timeZone: string, style: "short" | "long") {
  return date.toLocaleDateString("en-US", { timeZone, weekday: style });
}

export default async function TodayPage({ searchParams }: Props) {
  const session = await requireSession();
  // Crew land on My Jobs (see proxy.ts); this page is the manager's board.
  if (!canManageJobs(session.user)) redirect("/dashboard/my-jobs");

  const orgId = session.user.orgId;
  const [{ day }, timeZone, now] = await Promise.all([
    searchParams,
    getOrgTimeZone(orgId),
    getEffectiveNow(),
  ]);
  const [notifications, dispatch] = await Promise.all([
    listNotifications(orgId).catch(() => null),
    loadDispatch(orgId, now).catch(() => null),
  ]);

  const dayKeys = dispatchWeekDayKeys(now, timeZone);
  const selected = dayKeys.find((key) => key === day) ?? dayKeys[0];

  const problemsByRun = groupProblemsByRun(dispatch?.problems ?? []);
  const runs: TodayRun[] = (dispatch?.events ?? []).map((event) => ({
    ...event,
    at: event.at.toISOString(),
    problems: problemsByRun.get(dispatchRunKey(event)) ?? [],
  }));

  const days = dayKeys.map((key, index) => {
    const date = startOfBusinessDay(key, timeZone);
    const dayRuns = runs.filter((run) => run.dayKey === key);
    return {
      key,
      date,
      runs: dayRuns,
      toFix: dayRuns.filter((run) => run.problems.length > 0).length,
      label:
        index === 0
          ? "Today"
          : `${weekday(date, timeZone, "short")} ${Number(key.slice(8))}`,
      phrase:
        index === 0
          ? "today"
          : index === 1
            ? "tomorrow"
            : weekday(date, timeZone, "long"),
    };
  });
  const current = days.find((d) => d.key === selected) ?? days[0];

  return (
    <div className="space-y-10">
      <div>
        <PageHeader
          title={
            dispatch
              ? dispatchHeadline(
                  current.runs.length,
                  current.toFix,
                  current.phrase
                )
              : "Today"
          }
          description={`${formatJobDate(current.date, timeZone)} · Times are ${timeZoneLabel(timeZone)}`}
          actions={
            <div className="flex flex-wrap items-center gap-2 lg:hidden">
              <Button asChild size="sm">
                <Link href="/dashboard/jobs?new=1">+ New job</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard/settings/time-off">Time off</Link>
              </Button>
            </div>
          }
        />

        {dispatch ? (
          <section
            className="mt-6"
            data-demo-tour="dispatch-today"
            aria-label="Load-ins and load-outs"
          >
            <UnderlineTabs
              label="Day"
              tabs={days.map((d) => ({
                id: d.key,
                href:
                  d.key === dayKeys[0]
                    ? "/dashboard"
                    : `/dashboard?day=${d.key}`,
                label: d.label,
                detail:
                  d.runs.length === 0
                    ? "No runs"
                    : `${d.runs.length} run${d.runs.length === 1 ? "" : "s"}`,
                active: d.key === current.key,
                alert: d.toFix > 0 ? `${d.toFix} to fix` : undefined,
              }))}
            />
            {current.runs.length > 0 ? (
              <TodayRuns runs={current.runs} timeZone={timeZone} />
            ) : (
              <p className="lp-rows-empty">
                Nothing loads in or out {current.phrase}.
              </p>
            )}
            <p className="mt-3 text-[13px]">
              <Link
                href={jobsCalendarDayHref(current.key)}
                className="lp-link-quiet"
              >
                Open the jobs calendar
              </Link>
            </p>
          </section>
        ) : (
          <p className="lp-rows-empty" role="status">
            We couldn’t load the schedule. Refresh to try again.
          </p>
        )}
      </div>

      <WaitingOnYou items={notifications} timeZone={timeZone} />
    </div>
  );
}
