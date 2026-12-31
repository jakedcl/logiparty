/** Catalog photo at the start of an item row, or a plain tile without one. */
export function JobItemPhoto({ url }: { url: string | null }) {
  if (!url) return <span className="lp-row-photo" aria-hidden />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed storage URLs or static demo photos
    <img src={url} alt="" loading="lazy" className="lp-row-photo" />
  );
}

export function jobItemDetail(line: {
  itemSku: string | null;
  itemType: string;
}): string {
  return [line.itemSku, line.itemType === "org" ? "Our equipment" : "Client item"]
    .filter(Boolean)
    .join(" · ");
}
