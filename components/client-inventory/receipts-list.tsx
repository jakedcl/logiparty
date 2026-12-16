import type { ClientInventoryReceiptView } from "@/lib/actions/client-inventory-receiving";

function formatWhen(iso: Date | string) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ClientInventoryReceiptsList({
  receipts,
  showReceiver = true,
}: {
  receipts: ClientInventoryReceiptView[];
  showReceiver?: boolean;
}) {
  if (receipts.length === 0) {
    return (
      <p className="text-sm text-neutral-500 py-2">No inbound receipts yet.</p>
    );
  }

  return (
    <div className="lp-table-wrap">
      <table className="lp-table min-w-[640px]">
        <thead>
          <tr>
            <th className="py-2 px-3 font-medium">When</th>
            <th className="py-2 px-3 font-medium">Item</th>
            <th className="py-2 px-3 font-medium w-[4rem]">Qty</th>
            <th className="py-2 px-3 font-medium">Carrier</th>
            <th className="py-2 px-3 font-medium">Condition</th>
            {showReceiver ? (
              <th className="py-2 px-3 font-medium">Received by</th>
            ) : null}
            <th className="py-2 px-3 font-medium">Photos</th>
          </tr>
        </thead>
        <tbody>
          {receipts.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="py-2 px-3 text-sm text-neutral-600 whitespace-nowrap">
                {formatWhen(r.createdAt)}
              </td>
              <td className="py-2 px-3">
                <span className="font-mono text-xs text-neutral-600">{r.itemSku}</span>
                <span className="block text-neutral-900">{r.itemName}</span>
              </td>
              <td className="py-2 px-3 tabular-nums">{r.quantityReceived}</td>
              <td className="py-2 px-3 text-sm text-neutral-600">
                {r.carrier?.trim() || "—"}
              </td>
              <td className="py-2 px-3 text-sm text-neutral-600 max-w-[12rem]">
                {r.conditionNotes?.trim() || "—"}
                {r.weightLbs != null && r.weightLbs !== "" ? (
                  <span className="block text-xs text-neutral-400">
                    {r.weightLbs} lbs
                  </span>
                ) : null}
              </td>
              {showReceiver ? (
                <td className="py-2 px-3 text-sm text-neutral-600 whitespace-nowrap">
                  {r.receivedByName}
                </td>
              ) : null}
              <td className="py-2 px-3">
                <ul className="flex flex-wrap gap-2">
                  {r.photos.map((p) =>
                    p.downloadUrl ? (
                      <li key={p.id}>
                        <a
                          href={p.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-neutral-800 underline underline-offset-2"
                        >
                          {p.fileName}
                        </a>
                      </li>
                    ) : (
                      <li key={p.id} className="text-xs text-neutral-400">
                        {p.fileName}
                      </li>
                    )
                  )}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}