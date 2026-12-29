import { TwoLineCell } from "@/components/ui/two-line-cell";

/** Shared Client / Equipment scan line: name on top, SKU (and optional note) under it. */
export function catalogItemSecondary(
  sku: string,
  description?: string | null
): string {
  const desc = description?.trim();
  return desc ? `${sku} · ${desc}` : sku;
}

export function CatalogItemCell({
  name,
  sku,
  description,
}: {
  name: string;
  sku: string;
  description?: string | null;
}) {
  return (
    <TwoLineCell
      primary={name}
      secondary={
        <span className="font-mono">{catalogItemSecondary(sku, description)}</span>
      }
    />
  );
}

export function LocationCell({ value }: { value?: string | null }) {
  const loc = value?.trim();
  return <span className="app-table-meta">{loc || "—"}</span>;
}
