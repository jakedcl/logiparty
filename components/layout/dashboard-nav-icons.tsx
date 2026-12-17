import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CircleHelp,
  ClipboardCheck,
  Users,
  FileText,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  Truck,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { DashboardNavIconKey } from "@/lib/navigation/dashboard-nav-icons";

const MAP: Record<DashboardNavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  dispatch: Truck,
  jobs: Briefcase,
  "my-jobs": ClipboardCheck,
  inventory: Package,
  quotes: FileText,
  invoices: Receipt,
  "storage-billing": Warehouse,
  clients: Building2,
  team: Users,
  reports: BarChart3,
  notifications: Bell,
  settings: Settings,
  help: CircleHelp,
};

export function DashboardNavIcon({
  iconKey,
  className,
  active,
}: {
  iconKey?: DashboardNavIconKey;
  className?: string;
  active?: boolean;
}) {
  if (!iconKey) return null;
  const Icon = MAP[iconKey];
  return (
    <Icon
      className={className}
      strokeWidth={1.6}
      aria-hidden
      data-active-icon={active ? "" : undefined}
    />
  );
}