import { redirect } from "next/navigation";
import { DispatchDayTable } from "@/components/dispatch/dispatch-day-table";
import { DispatchProblemsBar } from "@/components/dispatch/dispatch-problems-bar";
import { DispatchWeekStrip } from "@/components/dispatch/dispatch-week-strip";
import { PageHeader } from "@/components/ui/page-header";
import { loadDispatch } from "@/lib/actions/dispatch";
import { canManageJobs } from "@/lib/auth/permissions";
import { formatJobDate } from "@/lib/format/date";
import { requireSession } from "@/lib/org/context";
import { getOrgTimeZone } from "@/lib/org/time-zone";
import { getEffectiveNow } from "@/lib/time/effective-now";
import { startOfBusinessDay } from "@/lib/jobs/dispatch";
import { timeZoneLabel } from "@/lib/time/zone";

export default async function DispatchPage() {
  const session = await requireSession();
  if (!canManageJobs(session.user)) redirect("/dashboard");

  const timeZone = await getOrgTimeZone(session.user.orgId);
  const effectiveNow = await getEffectiveNow();
  const { todayKey, tomorrowKey, events, problems } = await loadDispatch(
    session.user.orgId,
    effectiveNow
  );

  const todayLabel = formatJobDate(startOfBusinessDay(todayKey, timeZone), timeZone);
  const tomorrowLabel = formatJobDate(startOfBusinessDay(tomorrowKey, timeZone), timeZone);

  const todayEvents = events
    .filter((e) => e.dayKey === todayKey)
    .map((event) => ({ ...event, at: event.at.toISOString() }));
  const tomorrowEvents = events
    .filter((e) => e.dayKey === tomorrowKey)
    .map((event) => ({ ...event, at: event.at.toISOString() }));

  return (
    <div className="space-y-8">
      <PageHeader
        title="Dispatch"
        description={`Load-ins and load-outs for today and tomorrow. Times are ${timeZoneLabel(timeZone)}.`}
      />

      <div className="space-y-3">
        <DispatchWeekStrip />
        <DispatchProblemsBar problems={problems} />
      </div>

      <section className="space-y-3" data-demo-tour="dispatch-today">
        <h2 className="app-section-label">Today · {todayLabel}</h2>
        <DispatchDayTable
          events={todayEvents}
          emptyMessage="No load-ins or load-outs scheduled for today."
          assignable
          timeZone={timeZone}
        />
      </section>

      <section className="space-y-3">
        <h2 className="app-section-label">Tomorrow · {tomorrowLabel}</h2>
        <DispatchDayTable
          events={tomorrowEvents}
          emptyMessage="No load-ins or load-outs scheduled for tomorrow."
          assignable
          timeZone={timeZone}
        />
      </section>
    </div>
  );
}
