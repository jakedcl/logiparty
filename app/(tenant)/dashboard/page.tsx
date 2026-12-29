import Link from "next/link";
import { NeedsAttentionCard } from "@/components/dashboard/needs-attention-card";
import { DashboardDispatchCard } from "@/components/dashboard/dashboard-dispatch-card";
import { DispatchDayTable } from "@/components/dispatch/dispatch-day-table";
import { WorkspaceOverview } from "@/components/layout/workspace-overview";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { loadDispatch } from "@/lib/actions/dispatch";
import { listJobClientCompanies, listJobs } from "@/lib/actions/jobs";
import { listMyJobs } from "@/lib/actions/my-jobs";
import { listNotifications } from "@/lib/actions/notifications";
import {
  canManageJobs,
  canSubmitAvailability,
  canViewMyJobs,
} from "@/lib/auth/permissions";
import type { Job } from "@/lib/db/schema";
import {
  formatJobDate,
  formatShortWeekdayDate,
} from "@/lib/format/date";
import { startOfBusinessDay } from "@/lib/jobs/dispatch";
import { requireSession } from "@/lib/org/context";
import { getEffectiveNow } from "@/lib/time/effective-now";

const NEEDS_LIMIT = 5;

function firstNameFrom(name: string | null | undefined): string | null {
  const part = name?.trim().split(/\s+/)[0];
  return part || null;
}

/** Soonest job_start first; undated jobs last. */
function sortSoonestFirst<T extends { jobStart: Date | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const at = a.jobStart?.getTime() ?? Number.POSITIVE_INFINITY;
    const bt = b.jobStart?.getTime() ?? Number.POSITIVE_INFINITY;
    return at - bt;
  });
}

export default async function DashboardPage() {
  const session = await requireSession();
  const isManager = canManageJobs(session.user);
  const isStaff = canViewMyJobs(session.user);
  const canTimeOff = canSubmitAvailability(session.user);
  const firstName = firstNameFrom(session.user.name);
  const effectiveNow = await getEffectiveNow();

  const [notifications, managerJobs, , myJobs, dispatch] =
    await Promise.all([
      listNotifications(session.user.orgId).catch(() => null),
      isManager ? listJobs(session.user.orgId) : Promise.resolve([] as Job[]),
      isManager
        ? listJobClientCompanies(session.user.orgId)
        : Promise.resolve([]),
      isStaff && !isManager
        ? listMyJobs(session.user.orgId)
        : Promise.resolve([]),
      isManager
        ? loadDispatch(session.user.orgId, effectiveNow).catch(() => null)
        : Promise.resolve(null),
    ]);

  const allActive = (isManager ? managerJobs : myJobs).filter(
    (job) => job.status === "upcoming" || job.status === "ready"
  );
  const readyJobs = allActive.filter((job) => job.status === "ready");
  const pendingCount = notifications?.length ?? 0;
  const needs = notifications?.slice(0, NEEDS_LIMIT) ?? [];

  const draftRequests =
    notifications?.filter((n) => n.kind === "draft_request").length ?? 0;
  const attentionFooter =
    notifications === null
      ? "Inbox unavailable"
      : draftRequests > 0
        ? `${draftRequests} client request${draftRequests === 1 ? "" : "s"} waiting on you`
        : pendingCount > 0
          ? `${pendingCount} item${pendingCount === 1 ? "" : "s"} in inbox`
          : "Inbox clear";

  const weekJobs = sortSoonestFirst(allActive).filter((job) => {
    if (!job.jobStart) return false;
    const diff =
      (job.jobStart.getTime() - effectiveNow.getTime()) / 86_400_000;
    return diff >= 0 && diff < 7;
  });
  const nextJob = sortSoonestFirst(allActive)[0];
  const activeFooter =
    weekJobs.length > 0 && nextJob?.jobStart
      ? `${weekJobs.length} this week · next ${formatShortWeekdayDate(nextJob.jobStart)}`
      : `${allActive.length} upcoming or ready`;

  const loadOutSoon = readyJobs.filter((job) => {
    if (!job.loadOutEnd) return false;
    const end = job.loadOutEnd.getTime();
    const start = effectiveNow.getTime();
    return end >= start && end - start < 2 * 86_400_000;
  });
  const readyFooter =
    loadOutSoon.length > 0
      ? `${loadOutSoon.length} load out today and tomorrow`
      : readyJobs.length > 0
        ? "Ready to go"
        : "None marked ready yet";

  let dispatchTodayCount = 0;
  let dispatchDetail: string | undefined;
  let dispatchWarning: string | undefined;
  let todayLabel = "";
  let tomorrowLabel = "";
  let todayEvents: Awaited<ReturnType<typeof loadDispatch>>["events"] = [];
  let tomorrowEvents: typeof todayEvents = [];

  if (dispatch) {
    todayLabel = formatJobDate(startOfBusinessDay(dispatch.todayKey));
    tomorrowLabel = formatJobDate(startOfBusinessDay(dispatch.tomorrowKey));
    todayEvents = dispatch.events.filter((e) => e.dayKey === dispatch.todayKey);
    tomorrowEvents = dispatch.events.filter(
      (e) => e.dayKey === dispatch.tomorrowKey
    );
    dispatchTodayCount = todayEvents.length;
    const loadIn = todayEvents.filter((e) => e.kind === "load_in").length;
    const loadOut = todayEvents.filter((e) => e.kind === "load_out").length;
    dispatchDetail = `${loadIn} load-in, ${loadOut} load-out`;
    const unassigned = todayEvents.filter((e) => e.trucks.length === 0).length;
    if (unassigned > 0) {
      dispatchWarning = `${unassigned} run${unassigned === 1 ? "" : "s"} has no truck assigned`;
    }
  }

  const summaryLine = isManager
    ? `${formatJobDate(effectiveNow)} · ${dispatchTodayCount} run${dispatchTodayCount === 1 ? "" : "s"} today${pendingCount > 0 ? `, ${pendingCount} need attention` : ""}`
    : `${formatJobDate(effectiveNow)} · ${allActive.length} assigned job${allActive.length === 1 ? "" : "s"}`;

  return (
    <div className="space-y-8">
      <PageHeader
        title={firstName ? `Welcome, ${firstName}` : "Welcome"}
        description={summaryLine}
        actions={
          <>
            {isManager ? (
              <div className="flex flex-wrap items-center gap-2 lg:hidden">
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard/settings/time-off">Time off</Link>
                </Button>
                <Button asChild size="sm">
                  <Link href="/dashboard/jobs?new=1">+ New job</Link>
                </Button>
              </div>
            ) : null}
            {isStaff && !isManager ? (
              <>
                <Button asChild variant="outline" size="sm">
                  <Link href="/dashboard/my-jobs">My jobs</Link>
                </Button>
                {canTimeOff ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard/settings/time-off">Time off</Link>
                  </Button>
                ) : null}
              </>
            ) : null}
          </>
        }
      />

      <WorkspaceOverview
        attentionCount={notifications === null ? null : pendingCount}
        attentionDetail={attentionFooter}
        activeCount={allActive.length}
        activeDetail={activeFooter}
        readyCount={readyJobs.length}
        readyDetail={readyFooter}
        dispatchCount={isManager && dispatch ? dispatchTodayCount : null}
        dispatchDetail={dispatchDetail}
        dispatchWarning={dispatchWarning}
      />

      {isManager && dispatch ? (
        <DashboardDispatchCard
          todayLabel={todayLabel}
          tomorrowLabel={tomorrowLabel}
          todayPanel={
            <DispatchDayTable
              events={todayEvents}
              emptyMessage="No load-ins or load-outs scheduled for today."
            />
          }
          tomorrowPanel={
            <DispatchDayTable
              events={tomorrowEvents}
              emptyMessage="No load-ins or load-outs scheduled for tomorrow."
            />
          }
        />
      ) : null}

      {notifications === null ? (
        <section className="space-y-3">
          <p className="app-empty" role="status">
            We couldn’t load your inbox. Open Notifications to try again.
          </p>
        </section>
      ) : (
        <NeedsAttentionCard
          items={needs}
          totalCount={pendingCount}
          limit={NEEDS_LIMIT}
        />
      )}
    </div>
  );
}