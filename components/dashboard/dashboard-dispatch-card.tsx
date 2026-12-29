"use client";

import Link from "next/link";
import { useState } from "react";
import { FlatSegmented } from "@/components/ui/flat-segmented";

type Props = {
  todayLabel: string;
  tomorrowLabel: string;
  todayPanel: React.ReactNode;
  tomorrowPanel: React.ReactNode;
};

export function DashboardDispatchCard({
  todayLabel,
  tomorrowLabel,
  todayPanel,
  tomorrowPanel,
}: Props) {
  const [day, setDay] = useState<"today" | "tomorrow">("today");
  const dayLabel = day === "today" ? todayLabel : tomorrowLabel;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="app-section-label">Today’s dispatch</h2>
        <span className="lp-section-meta">{dayLabel}</span>
        <FlatSegmented
          className="ml-1"
          value={day}
          onChange={(id) => setDay(id as "today" | "tomorrow")}
          segments={[
            { id: "today", label: "Today" },
            { id: "tomorrow", label: "Tomorrow" },
          ]}
        />
        <Link href="/dashboard/dispatch" className="lp-link-quiet ml-auto">
          Open dispatch →
        </Link>
      </div>
      {day === "today" ? todayPanel : tomorrowPanel}
    </section>
  );
}
