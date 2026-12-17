"use client";

import { useState } from "react";
import type { ClientInventoryItem } from "@/lib/db/schema";
import { AddItemPanel } from "@/components/client-inventory/add-item-panel";
import { ReceiveInboundPanel } from "@/components/client-inventory/receive-inbound-panel";
import { ImportInventoryCsvPanel } from "@/components/inventory/import-csv-panel";
import { Button } from "@/components/ui/button";

type Panel = "add" | "import" | "receive" | null;

export function ClientInventoryHubToolbar({
  clientCompanyId,
  caption,
  items,
}: {
  clientCompanyId: string;
  caption?: string;
  items: ClientInventoryItem[];
}) {
  const [panel, setPanel] = useState<Panel>(null);

  const toggle = (next: Panel) => {
    setPanel((current) => (current === next ? null : next));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        {caption ? (
          <p className="text-sm text-neutral-500 max-w-2xl pt-0.5">{caption}</p>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant={panel === "add" ? "secondary" : "default"}
            onClick={() => toggle("add")}
          >
            {panel === "add" ? "Cancel" : "Add item"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={panel === "import" ? "secondary" : "outline"}
            onClick={() => toggle("import")}
          >
            {panel === "import" ? "Cancel" : "Import CSV"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={panel === "receive" ? "secondary" : "outline"}
            onClick={() => toggle("receive")}
          >
            {panel === "receive" ? "Cancel" : "Receive shipment"}
          </Button>
        </div>
      </div>
      {panel === "add" ? (
        <AddItemPanel
          clientCompanyId={clientCompanyId}
          open
          onOpenChange={(open) => setPanel(open ? "add" : null)}
          showTrigger={false}
        />
      ) : null}
      {panel === "import" ? (
        <ImportInventoryCsvPanel
          catalog="client"
          clientCompanyId={clientCompanyId}
          open
          onOpenChange={(open) => setPanel(open ? "import" : null)}
          showTrigger={false}
        />
      ) : null}
      {panel === "receive" ? (
        <ReceiveInboundPanel
          clientCompanyId={clientCompanyId}
          items={items}
          open
          onOpenChange={(open) => setPanel(open ? "receive" : null)}
          showTrigger={false}
        />
      ) : null}
    </div>
  );
}