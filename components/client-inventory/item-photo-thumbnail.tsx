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
        className="rounded border border-neutral-200 bg-neutral-50 object-cover shrink-0"
      />
    );
  }

  return (
    <div
      className="rounded border border-dashed border-neutral-200 bg-neutral-50/80 flex items-center justify-center shrink-0 text-[10px] text-neutral-400 text-center leading-tight px-0.5"
      style={{ width: dim, height: dim }}
      title={name}
      aria-hidden
    >
      No photo
    </div>
  );
}