const DEFAULT_PUBLIC_DEMO_ORIGIN = "https://try.logiparty.com";

/** Hosted Northline try-it demo origin (env override, else production default). */
export function marketingPublicDemoOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_ORIGIN?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return DEFAULT_PUBLIC_DEMO_ORIGIN;
}

/** CTA target for the hosted public Northline try-it demo, when configured. */
export function northlinePublicDemoLaunchHref(): string | null {
  const origin = process.env.NEXT_PUBLIC_NORTHLINE_PUBLIC_DEMO_ORIGIN?.trim();
  if (!origin) return null;
  return `${origin.replace(/\/$/, "")}/demo/launch`;
}

/** Marketing site demo CTA — public Northline launch URL (always hosted demo). */
export function marketingDemoHref(): string {
  return (
    northlinePublicDemoLaunchHref() ??
    `${marketingPublicDemoOrigin()}/demo/launch`
  );
}

export function marketingDemoIsExternal(): boolean {
  return true;
}