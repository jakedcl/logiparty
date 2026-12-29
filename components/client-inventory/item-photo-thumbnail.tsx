/** Catalog photo thumb. Default 40px so Client rows match list density. Photos stay optional. */
export function ClientInventoryItemPhotoThumbnail({
  photoUrl,
  name,
  size = "sm",
}: {
  photoUrl: string | null;
  name: string;
  size?: "sm" | "md";
}) {
  const dim = size === "md" ? 48 : 40;
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- signed R2 URLs are ephemeral
      <img
        src={photoUrl}
        alt=""
        width={dim}
        height={dim}
        className="h-10 w-10 shrink-0 rounded border border-[var(--line)] bg-[var(--surface-hover,#fafbfc)] object-cover"
        style={size === "md" ? { width: dim, height: dim } : undefined}
      />
    );
  }

  return (
    <div
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-dashed border-[var(--line)] bg-[var(--surface-hover,#fafbfc)] px-0.5 text-center text-[10px] leading-tight text-[var(--ink-3)]"
      style={size === "md" ? { width: dim, height: dim } : undefined}
      title={name}
      aria-hidden
    >
      No photo
    </div>
  );
}
