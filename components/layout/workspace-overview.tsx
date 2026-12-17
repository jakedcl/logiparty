import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  CheckSquare,
  ChevronRight,
  Truck,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  attentionCount: number | null;
  attentionDetail?: string;
  attentionHref?: string;
  activeCount: number;
  activeDetail?: string;
  activeHref?: string;
  readyCount: number;
  readyDetail?: string;
  readyHref?: string;
  dispatchCount?: number | null;
  dispatchDetail?: string;
  dispatchWarning?: string;
  dispatchHref?: string;
};

function KpiCard({
  href,
  label,
  icon,
  value,
  unit,
  footer,
  footerWarning,
  className,
}: {
  href?: string;
  label: string;
  icon: React.ReactNode;
  value: React.ReactNode;
  unit?: string;
  footer?: React.ReactNode;
  footerWarning?: string;
  className?: string;
}) {
  const body = (
    <>
      <ChevronRight className="lp-kpi-chevron h-4 w-4" aria-hidden />
      <div className="lp-kpi-label">
        {icon}
        <span>{label}</span>
      </div>
      <div className="lp-kpi-value">
        <b>{value}</b>
        {unit ? <span>{unit}</span> : null}
      </div>
      {footer || footerWarning ? (
        <div className="lp-kpi-footer">
          {footerWarning ? (
            <span className="warn flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {footerWarning}
            </span>
          ) : (
            footer
          )}
        </div>
      ) : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cn("lp-kpi-card", className)}>
        {body}
      </Link>
    );
  }
  return <div className={cn("lp-kpi-card", className)}>{body}</div>;
}

export function WorkspaceOverview({
  attentionCount,
  attentionDetail,
  attentionHref = "/dashboard/notifications",
  activeCount,
  activeDetail = "upcoming or ready",
  activeHref = "/dashboard/jobs",
  readyCount,
  readyDetail = "marked ready to go",
  readyHref = "/dashboard/jobs?status=ready",
  dispatchCount,
  dispatchDetail,
  dispatchWarning,
  dispatchHref = "/dashboard/dispatch",
}: Props) {
  const needsDetail =
    attentionDetail ??
    (attentionCount === null ? "Inbox unavailable" : "pending inbox");

  return (
    <div>
      <dl className="lp-kpi-grid" aria-label="Workspace overview">
        <KpiCard
          href={attentionHref}
          label="Needs attention"
          icon={<AlertTriangle className="h-4 w-4" aria-hidden />}
          value={attentionCount ?? "—"}
          unit={attentionCount === null ? undefined : "pending"}
          footer={
            attentionCount !== null && attentionCount > 0
              ? needsDetail
              : attentionCount === null
                ? needsDetail
                : "Inbox clear"
          }
        />
        <KpiCard
          href={activeHref}
          label="Active jobs"
          icon={<Briefcase className="h-4 w-4" aria-hidden />}
          value={activeCount}
          unit="upcoming or ready"
          footer={activeDetail}
        />
        <KpiCard
          href={readyHref}
          label="Ready jobs"
          icon={<CheckSquare className="h-4 w-4" aria-hidden />}
          value={readyCount}
          unit="marked ready to go"
          footer={readyDetail}
        />
        {dispatchCount != null ? (
          <KpiCard
            href={dispatchHref}
            label="Today’s dispatch"
            icon={<Truck className="h-4 w-4" aria-hidden />}
            value={dispatchCount}
            unit="runs"
            footer={dispatchDetail}
            footerWarning={dispatchWarning}
            className="hidden md:block"
          />
        ) : null}
      </dl>
    </div>
  );
}