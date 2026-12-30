"use client";

import { removeClientContact } from "@/lib/actions/clients";
import { RemovePersonItem } from "@/components/ui/remove-person-item";
import { RowActionsMenu } from "@/components/ui/row-actions-menu";

export function ContactMenu({
  clientUserId,
  name,
  companyName,
}: {
  clientUserId: string;
  name: string;
  companyName: string;
}) {
  return (
    <RowActionsMenu>
      <RemovePersonItem
        action={removeClientContact}
        field="clientUserId"
        id={clientUserId}
        message={[
          `Remove ${name} from ${companyName}?`,
          `They lose access to ${companyName} in the client portal right away, and any pending invite to it is cancelled. If they are also on your team, their staff access stays.`,
          "Past requests, documents and notes are kept.",
        ].join("\n\n")}
      />
    </RowActionsMenu>
  );
}
